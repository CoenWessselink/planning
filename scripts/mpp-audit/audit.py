#!/usr/bin/env python3
"""Read-only, offline audit of MPP compound files. Stdlib only; values are never logged.
Example: python audit.py --fixtures /path/to/fixtures/*.mpp
         python audit.py --summary result.mpp
A generic scan reports all potential indicators (even a visible project title).
Use cws_check.py for the more specific CWS export policy.
No macro execution, no application readers, no document uploads.
"""
import argparse, collections, json, pathlib, re, struct, sys
from xml.etree import ElementTree

FREE, EOC, FAT, DIF = 0xffffffff, 0xfffffffe, 0xfffffffd, 0xfffffffc
def u16(b,p): return struct.unpack_from('<H',b,p)[0]
def u32(b,p): return struct.unpack_from('<I',b,p)[0]
def u64(b,p): return struct.unpack_from('<Q',b,p)[0]
def array(b): return [v for v, in struct.iter_unpack('<I',b)]
class AuditError(ValueError):
    pass

def require(ok, msg):
    if not ok: raise AuditError(msg)
def ceildiv(n, size): return (n + size - 1) // size

# These names describe the MPP schema. Unfamiliar directory names could contain PII.
STANDARD = set('VarMeta FixedData FixedMeta Var2Data VarData Fixed2Data Fixed2Meta Props Props14 Props12 Props9 CV_iew CFilter CTable CReport CUdm CEdl CCommandBar CMap CVba CGrouping TBkndTask TBkndRsc TBkndCal TBkndAssn TBkndCons TBkndOutlCode CDrawing VBA PROJECTwm PROJECT ThisProject _VBA_PROJECT dir'.split()) | {
    'Root Entry','\x01CompObj','\x05SummaryInformation','\x05DocumentSummaryInformation'}
def safe_name(name,i):
    if name in STANDARD or re.fullmatch(r' +[0-9]{2,3}|[0-9a-f]{8}_[0-9a-f]{8}|__SRP_\d+',name): return name.strip(' \x01\x05')
    return 'unknown#%d'%i

class Compound:
    def __init__(self, data):
        self.data = data
        self.streams = {}
        self.alerts = collections.Counter()
        self.idle = collections.defaultdict(collections.Counter)
        self.directory = collections.Counter()
        self.storage_names = []
        self.parse()

    def unused(self, kind, b):
        if not b: return
        stats=self.idle[kind]
        stats['bytes']+=len(b)
        if any(b):
            stats['nonzero']+=len(b)-b.count(0)
            stats['regions_nonzero']+=1

    def parse(self):
        b=self.data
        require(b[:8]==bytes.fromhex('d0cf11e0a1b11ae1') and len(b)>=512,'invalid CFB header')
        major=u16(b,26)
        require(major in (3,4) and u16(b,28)==65534 and u16(b,30)==(9 if major==3 else 12) and u16(b,32)==6,'invalid CFB version or byte order')
        size=1<<u16(b,30)
        n=len(b)//size-1
        self.unused('partial_tail', b[(n+1)*size:])
        if len(b)%size: self.alerts['partial_tail']+=1
        self.unused('header_reserved', b[8:24]+b[34:40]+b[512:size])
        if u32(b,52): self.directory['transaction_signature']+=1
        require(u32(b,56)==4096,'invalid ministream threshold')
        def sector(i):
            require(0<=i<n,'sector out of bounds')
            return b[(i+1)*size:(i+2)*size]
        used={}
        def own(i, kind):
            require(i not in used,'overlapping sector chain')
            used[i]=kind
        fatids=array(b[76:512])
        i=u32(b,68)
        for _ in range(u32(b,72)):
            own(i,'DIFAT')
            entries=array(sector(i)); i=entries.pop()
            fatids+=entries
        require(i in (FREE,EOC),'invalid DIFAT end')
        fatcount=u32(b,44)
        require(fatcount<=len(fatids) and all(f==FREE for f in fatids[fatcount:]),'unexpected data in DIFAT')
        fat=[]
        for i in fatids[:fatcount]:
            own(i,'FAT')
            fat+=array(sector(i))
        if len(fat)<n:
            # Several fixtures append a 0-padded trailer outside FAT coverage.
            self.alerts['sectors_beyond_FAT']+=n-len(fat)
            self.unused('beyond_FAT',b[(len(fat)+1)*size:(n+1)*size])
            n=len(fat)
        for i,typ in used.items(): require(fat[i]==(FAT if typ=='FAT' else DIF),'incorrect FAT control markers')
        def chain(idx, kind, nr=None):
            buf=[]
            while idx not in (FREE,EOC):
                own(idx,kind)
                buf.append(sector(idx))
                idx=fat[idx]
            if idx!=EOC and buf: self.alerts['incorrect_chain_end']+=1
            if nr is not None and nr != len(buf): self.alerts['incorrect_chain_length']+=1
            return b''.join(buf)
        d=chain(u32(b,48),'directory',u32(b,40) if major==4 else None)
        if major==3 and u32(b,40): self.alerts['unexpected_directory_count']+=1
        entries={}
        for i,p in enumerate(range(0,len(d),128)):
            record=d[p:p+128]; typ=record[66]
            if not typ:
                # A blank entry may use NOSTREAM for each tree link.
                clean=bytearray(record)
                for q in (68,72,76):
                    if u32(record,q)==FREE:clean[q:q+4]=bytes(4)
                self.unused('empty_directory', bytes(clean))
                continue
            namesize=u16(record,64)
            require(typ in (1,2,5) and 2<=namesize<=64 and namesize%2==0 and record[namesize-2:namesize]==bytes(2),'bad directory entry')
            name=record[:namesize-2].decode('utf-16le',errors='replace')
            key=safe_name(name,i)
            if typ!=2:self.storage_names.append(key)
            if i==0:self.root_clsid=record[80:96]
            if key.startswith('unknown#'): self.alerts['unknown_directory_name']+=1
            self.unused('name_padding', record[namesize:64])
            if any(record[80:96]): self.directory['clsid_root' if i==0 else 'clsid_storage_or_stream']+=1
            if u32(record,96): self.directory['state_bits']+=1
            if u64(record,100): self.directory['created']+=1
            if u64(record,108): self.directory['modified']+=1
            if typ==1 and (u32(record,116) or u64(record,120)): self.alerts['nonempty_storage_fields']+=1
            if typ==2 and u32(record,76)!=FREE: self.alerts['stream_has_children']+=1
            if record[67]>1: self.alerts['invalid_color']+=1
            entries[i]=(key,typ,u32(record,68),u32(record,72),u32(record,76),u32(record,116),u64(record,120))
        require(0 in entries and entries[0][1]==5,'missing root directory')
        paths={}
        work=[(0,'')]
        while work:
            i,parent=work.pop()
            if i==FREE:continue
            require(i in entries and i not in paths,'bad/cyclic directory link')
            name,typ,l,r,c,*_=entries[i]
            path=(parent+'/'+name).lstrip('/') if i else ''
            paths[i]=path
            work.extend([(l,parent),(r,parent),(c,path)])
        if len(entries)>len(paths): self.alerts['unlinked_directory_entries']+=len(entries)-len(paths)
        root_start,root_size=entries[0][-2:]
        root=chain(root_start,'mini_container',ceildiv(root_size,size))
        require(len(root)>=root_size,'short root stream')
        self.unused('mini_container_tail',root[root_size:])
        if root_size%64:self.alerts['partial_minisector']+=1
        root=root[:root_size]
        mfat=array(chain(u32(b,60),'miniFAT',u32(b,64)))
        miniused=set()
        for i,(name,typ,l,r,c,first,sz) in entries.items():
            if typ!=2:continue
            path=paths.get(i,'unlinked#%d'%i)
            if path in self.streams:
                self.alerts['duplicate_path']+=1
                path+='#%d'%i
            if sz==0:
                if first not in (EOC,FREE):self.alerts['empty_stream_pointer']+=1
                self.streams[path]=b''
                continue
            if sz>=4096:
                blocks=chain(first,'streams',ceildiv(sz,size))
                tail='sector_slack'
            else:
                z=first; pieces=[]
                while z not in (EOC,FREE):
                    require(z<len(mfat) and z not in miniused and z*64<len(root),'overlapping or bad mini-sector')
                    miniused.add(z)
                    pieces.append(root[z*64:(z+1)*64])
                    z=mfat[z]
                if z!=EOC or len(pieces)!=ceildiv(sz,64):self.alerts['incorrect_minichain']+=1
                blocks=b''.join(pieces)
                tail='mini_slack'
            require(len(blocks)>=sz,'short data chain')
            self.unused(tail,blocks[sz:])
            self.streams[path]=blocks[:sz]
        for j in range(ceildiv(len(root),64)):
            if j in miniused:continue
            orphan=j>=len(mfat) or mfat[j]!=FREE
            if orphan:self.alerts['orphan_minisector']+=1
            self.unused('orphan_mini' if orphan else 'free_mini',root[j*64:(j+1)*64])
        for j in range(n):
            if j in used:continue
            orphan=fat[j]!=FREE
            if orphan:self.alerts['orphan_sector']+=1
            self.unused('orphan' if orphan else 'free',sector(j))
        for name,table,cut in [('fat',fat,n),('minifat',mfat,ceildiv(len(root),64))]:
            bad=sum(v!=FREE for v in table[cut:])
            if bad:self.alerts['nonfree_unused_'+name]+=bad
        payload=sum(map(len,self.streams.values()))
        idle=sum(x['bytes'] for x in self.idle.values())
        # Independent check: the container + directory + all occupied and unused regions must tile the file.
        control=(512-22)+size*sum(v in ('DIFAT','FAT','miniFAT') for v in used.values())
        control+=sum(64+u16(d,128*i+64) for i in entries)
        require(payload+idle+control==len(b),'byte coverage mismatch')
        self.coverage={'file':len(b),'payload':payload,'unused':idle,'control':control,'streams':len(self.streams),'sector_size':size}

FIELD = {37748736:'Company',37748737:'Manager',37748741:'Comments',37748744:'Title',
         37748745:'Subject',37748748:'Author',37748749:'Keywords',37748809:'Category',
         37748810:'HyperlinkBase',893386760:'FilePath',641728561:'LinkPath',
         37748747:'ResourcePool',37748898:'SubprojectData',37748777:'ProjectGUID',
         893386756:'ProtectionHash',893386757:'ReservationHash',893386759:'EncryptionCode'}
SUMMARY = {2:'Title',3:'Subject',4:'Author',5:'Keywords',6:'Comments',7:'Template',
           8:'LastSavedBy',9:'Revision',10:'EditTime',11:'Printed',12:'Created',13:'Modified',
           17:'Thumbnail',18:'Application'}
DOC = {2:'Category',12:'HeadingPairs',13:'DocParts',14:'Manager',15:'Company',23:'Version',
       26:'ContentType',27:'ContentStatus',28:'Language',29:'VersionString'}

def parse_props(v,fields,remember):
    if not v: return
    require(len(v)>=16, 'truncated props')
    end=u32(v,0)+4
    require(16<=end<=len(v),'bad props length')
    if u32(v,4)!=end-4: fields['SizeMismatch']+=1
    if len(v)>end: fields['TrailingBytes']+=len(v)-end
    if any(v[end:]):fields['NonzeroTrailingBytes']+=len(v)-end-v[end:].count(0)
    pos=16
    for _ in range(u16(v,12)):
        require(pos+12<=end,'short property')
        length,key=u32(v,pos),u32(v,pos+4)
        pos+=12
        require(pos+length<=end,'short value')
        value=v[pos:pos+length]
        pos+=length
        if key in FIELD and any(value):
            name=FIELD[key]
            if name in ('ProjectGUID','ProtectionHash','ReservationHash','EncryptionCode','SubprojectData','ResourcePool'):
                fields[name]+=1
            else:
                text=value.decode('utf-16le',errors='ignore').split('\x00')[0].strip()
                if text:
                    fields[name]+=1
                    remember(name,text)
        if length%2:
            if pos<end and v[pos]: fields['NonzeroPadding']+=1
            pos+=1
    if pos!=end:fields['UnparsedBytes']+=abs(end-pos)

def parse_ole(v,document,fields,remember):
    if not v:return
    require(v[:2]==b'\xfe\xff' and len(v)>=48,'bad property set')
    count=u32(v,24)
    require(1<=count<=2,'bad section count')
    end=28+count*20
    for j in range(count):
        p=u32(v,44+j*20)
        section_end=p+u32(v,p)
        require(end<=p and section_end<=len(v),'section out of bounds')
        if any(v[end:p]):fields['SectionGap']+=1
        end=section_end
        n=u32(v,p+4)
        require(p+8+n*8<=end,'bad property count')
        index=sorted((p+u32(v,p+12+8*k),u32(v,p+8+8*k)) for k in range(n))
        cp=next((u16(v,a+4) for a,id in index if id==1),1252)
        for k,(a,pid) in enumerate(index):
            b=index[k+1][0] if k+1<n else end
            require(p+8+n*8<=a and a+4<=b<=end,'property offset out of bounds')
            if pid==1:continue
            if pid==0:
                fields['CustomDictionary']+=1; continue
            typ=u32(v,a)
            label=('Custom' if j else (DOC if document else SUMMARY).get(pid,'Other'))
            if typ in (30,31,8):
                size=u32(v,a+4)*(2 if typ==31 else 1)
                require(a+8+size<=b,'truncated OLE string')
                encoding='utf-16le' if typ in (31,8) or cp==1200 else 'cp'+str(cp)
                text=v[a+8:a+8+size].decode(encoding,errors='ignore').split('\x00')[0].strip()
                if text:
                    fields[label]+=1
                    if label not in ('Custom','Other','Application','Revision'):remember(label,text)
                if any(v[a+8+size:b]):fields['NonzeroPadding']+=1
            elif any(v[a+4:b]):
                fields[label]+=1
                if typ&0x1000 or typ in (65,71):fields['VectorsOrBlobs']+=1
    if any(v[end:]):fields['NonzeroTrailingBytes']+=1

# Regexes are indicators, not proof of identity. Check both UTF-16 alignments,
# narrow text, reconstructed streams (fragmentation), and the physical file.
HINTS = {
 'LocalPath': r'[A-Za-z]:[\\/][^\\/\x00\r\n]{2,}|/(?:Users|home|root|tmp)/[A-Za-z0-9._-]{2,}',
 'Profile':r'(?:[\\/]Users[\\/]|[\\/]Documents and Settings[\\/]|[\\/]home[\\/])[^\\/\x00]+',
 'UNC':r'\\\\[\w.-]{2,}\\[\w.-]{2,}',
 'URL':r'(?:https?|file|ftp)://[^\s\x00]{3,}|mailto:',
 'Mail':r'[\w.%+-]{1,64}@[\w.-]{1,120}\.[a-z]{2,12}',
 'FileReference':r'[A-Za-z0-9_-]{1,80}\.(?:mpp|mpt|xml|xlsx?|xlsm|docx?|pptx?|pdf|csv)(?:\b|$)',
 'SID':r'S-1-\d+-\d+-\d+',
 'TextGUID':r'[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}',
 'RichText':r'\{\\rtf\d',
}
PATTERNS = [(k,re.compile(v,re.I|re.ASCII)) for k,v in HINTS.items()]
def inspect_text(block):
    hits=collections.Counter()
    if not block:return hits
    for text in (block.decode('latin1'),block.decode('utf-16le','ignore'),block[1:].decode('utf-16le','ignore')):
        for name,reg in PATTERNS:
            hits[name]+=sum(1 for _ in reg.finditer(text))
    return +hits

def get_tokens(root):
    # Collect only local fixture/XML information in memory, never save its values.
    if root is None:return
    require(b'<!DOCTYPE' not in root.upper().replace(bytes(1),b''),'XML doctype not accepted')
    base=ElementTree.fromstring(root)
    for x in base.iter():
        parent=x.tag.split('}')[-1]
        if parent not in ('Project','Resource','Task','Assignment'):continue
        targets={'EmailAddress','NTAccount','Owner','HyperlinkAddress','Notes'}
        if parent=='Project':targets|={'Author','Company','Manager','Title','Subject','Name','Keywords','Comments','LastAuthor'}
        if parent=='Resource':targets|={'Name','Group','Initials','Code'}
        if parent=='Task':targets|={'Name'}
        for child in x:
            k=child.tag.split('}')[-1]
            if k in targets and child.text:yield parent+'.'+k,child.text.strip()

def masks(known):
    for typ,items in known.items():
        out=set()
        for value in items:
            if len(value)<4 or value.lower() in ('microsoft','project','user','task','none','standard','default','admin','administrator'):continue
            for enc in ('utf-16le','utf-8','cp1252'):
                try:out.add(value.encode(enc).lower())
                except UnicodeEncodeError:pass
        if out:yield typ,out

def index_tokens(streams,known):
    hits={}
    tokens=list(masks(known))
    for k,v in streams.items():
        if not v:continue
        lower=v.lower()
        info={kind:sum(lower.count(t) for t in items if t in lower) for kind,items in tokens}
        if any(info.values()):hits[k]={a:b for a,b in info.items() if b}
    return hits

def analyse(data,xml=None):
    f=Compound(data)
    logical=f.streams
    findings=dict(f.alerts); details={}; attributes={}
    known=collections.defaultdict(set)
    def remember(name,value):
        if not value:return
        known[name].add(value)
        if name in ('Author','Company','Manager','LastSavedBy','Project.Author','Project.Company','Project.Manager','Project.LastAuthor'):
            known['IdentityFragment'].update(re.findall(r'[^\W_]{4,}',value))
        if name in ('FilePath','LinkPath'):
            known['ProfileName'].update(re.findall(r'(?:[\\/]users[\\/]|[\\/]home[\\/])([^\\/\x00]+)',value,flags=re.I))
    for k,v in get_tokens(xml):remember(k,v)
    for path,blob in logical.items():
        result=collections.Counter()
        key=path.rsplit('/',1)[-1]
        try:
            if key.endswith('SummaryInformation'):
                parse_ole(blob,key.startswith('Document'),result,remember)
            elif key.startswith('Props'):
                parse_props(blob,result,remember)
        except (ValueError,LookupError,struct.error):result['MalformedMetadata']+=1
        if result: attributes[path]=result
        if any(part in ('VBA','_VBA_PROJECT','PROJECT','PROJECTwm','ThisProject') for part in path.split('/')):
            findings['VBA_streams']=findings.get('VBA_streams',0)+1
        result=inspect_text(blob)
        if result:details[path]=result
    report={'coverage':f.coverage,'directory':f.directory,'unused':dict(f.idle),'structural_flags':findings,
            'metadata':attributes,'text_indicators':details,'physical_indicators':inspect_text(data),
            'streams':{k:len(v) for k,v in sorted(logical.items())}}
    if known:
        report['known_values_by_location']=index_tokens({**logical,'@physical':data},known)
    return report,known

def violations(r):
    issues=set(r['structural_flags'])
    for k,v in r['unused'].items():
        if v.get('nonzero'):issues.add('nonzero_'+k)
    for key in r['directory']:
        if key!='clsid_root':issues.add('directory_'+key)
    for path,meta in r['metadata'].items():
        issues.update('metadata_'+k for k in meta)
    if r.get('known_values_by_location'):issues.add('known_values')
    if r['physical_indicators'] or r['text_indicators']:issues.add('text_indicator')
    return sorted(issues)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths',nargs='+',type=pathlib.Path)
    parser.add_argument('--fixtures',action='store_true',help='also scan local adjacent fixture XML')
    parser.add_argument('--strict',action='store_true',help='non-zero exit for any potential finding')
    parser.add_argument('--summary',action='store_true',help='omit stream map')
    args=parser.parse_args()
    status=0
    for num,path in enumerate(args.paths,1):
        try:
            alt=path.with_suffix('.xml')
            r,known=analyse(path.read_bytes(),alt.read_bytes() if args.fixtures and alt.is_file() else None)
            r['review']=violations(r)
            if args.summary:r.pop('streams')
            if args.strict and r['review']:status=max(status,1)
        except (ValueError,LookupError,struct.error,OSError,ElementTree.ParseError) as err:
            r={'parse_failure':type(err).__name__};status=2
        print(json.dumps({'index':num,**r},sort_keys=True))
    return status
if __name__=='__main__':sys.exit(main())
