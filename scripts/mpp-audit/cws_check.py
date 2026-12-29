#!/usr/bin/env python3
"""Independent offline policy for CWS's no-resources, no-notes MPP14 export.

Run from the root with:
  python cws_check.py --fixtures /path/to/reference-files --expected projected.json result.mpp
projected.json is {title, rows:[{n, name}]} or {project:{title}, tasks:[{uid, name}]}.
Omit --expected to inspect metadata without verifying the visible titles.
No raw document text, file names, or extracted identifiers are reported.
"""
import argparse, base64, json, pathlib, re, struct, sys
from collections import defaultdict
from audit import AuditError, Compound, analyse, array, index_tokens, require, u16, u32, FREE

MAGIC=4208963002
TABLES=('Task','Rsc','Cal','Cons','Assn','OutlCode')
SEGMENTS=('FixedMeta','FixedData','Fixed2Meta','Fixed2Data','VarMeta','Var2Data')
PROPERTY_SETS={'SummaryInformation':'e0859ff2f94f6810ab9108002b27b3d9',
               'DocumentSummaryInformation':'02d5cdd59c2e1b10939708002b2cf9ae'}
STREAMS=set(PROPERTY_SETS)|{'114/TBknd'+t+'/'+file for t in TABLES for file in SEGMENTS}|{'114/Props','Props14','CompObj'}
MAPS={131092,131093,131094,131095}
# Numeric, scalar properties which may change between exports.
COUNTS={65537,65538,65539,65540,16777217,16777218,16777219,16777220,16777221}
MUTABLE=COUNTS|{37748738,37748739,37748766,37753743,8388609}
ALLOWED=MAPS|MUTABLE|{37748744,37748750,37748740,37748764,37748769,37748773,37748765}
VARS={'Task':{188743694},'Cal':{222298113,222298120},'Assn':{255852593,255852594,255852631,255853178,255853209,255853211},'Rsc':set(),'Cons':set(),'OutlCode':set()}

def table(c,t,suffix):
    return c.streams['114/TBknd'+t+'/'+suffix]

def variables(c,t,strict=True):
    m=table(c,t,'VarMeta')
    v=table(c,t,'Var2Data')
    if strict:
        require(len(m)>=24 and u32(m,0)==MAGIC and u32(m,20)==len(v),'bad variable table')
        require(u32(m,8)*12+24==len(m),'bad variable count')
    spans=[]; seen=set()
    for i in range(24,min(len(m)-11,24+12*u32(m,8)),12):
        uid,off,key=array(m[i:i+12])
        end=off+4+u32(v,off)
        if strict:
            require(end<=len(v) and (uid,key) not in seen,'unexpected variable record')
            require(key in VARS[t],'unapproved variable field (notes/resources/custom data)')
        seen.add((uid,key))
        spans.append((off,end))
        yield uid,key,v[off+4:end]
    if strict:
        pos=0
        for start,end in sorted(spans):
            require(pos==start,'gap/overlap in variable records')
            pos=end
        require(pos==len(v),'trailing variable data')

def fixed(c,t,which=''):
    m=table(c,t,'Fixed'+which+'Meta')
    d=table(c,t,'Fixed'+which+'Data')
    require(len(m)>=16 and u32(m,0)==MAGIC and u32(m,12)==len(d),'bad fixed header')
    count=u32(m,8)
    if not count:
        require(len(m)==16 and not d,'extra data in empty table')
        return []
    require((len(m)-16)%count==0,'bad row count')
    width=(len(m)-16)//count
    require(width>=8,'short metadata')
    idx=[u32(m,i+4) for i in range(16,len(m),width)]+[len(d)]
    require(idx[0]==0 and all(a<b for a,b in zip(idx,idx[1:])),'bad row offsets')
    return [d[a:b] for a,b in zip(idx,idx[1:])]

def props(c):
    v=c.streams['114/Props'];p=16;out={}
    require(u32(v,0)==u32(v,4)==len(v)-4,'extra property data')
    for _ in range(u16(v,12)):
        size,key,typ=array(v[p:p+12])
        require(key in ALLOWED and key not in out,'unapproved property')
        p+=12
        out[key]=(typ,v[p:p+size])
        p+=size+(size&1)
    require(p==len(v) and set(out)==ALLOWED,'unexpected property set')
    return out

def text_field(data):
    require(data.endswith(b'\0\0') and len(data)%2==0,'bad string')
    s=data.decode('utf-16le').rstrip('\0')
    require('\0' not in s and len(data)-len(s.encode('utf-16le')) in (2,4),'embedded or trailing data')
    return s

def seed(path):
    v=path.read_text()
    m=re.search(r'records="([A-Za-z0-9+/=]+)"',v)
    require(m is not None,'missing seed')
    data=base64.b64decode(m[1],validate=True)
    report,_=analyse(data)
    require(not report['metadata'] and not report['structural_flags'] and not report['physical_indicators'],'unexpected seed metadata')
    require(not any(t.get('nonzero') for t in report['unused'].values()),'seed padding not empty')
    require(set(report['directory'])=={'clsid_root'},'unexpected seed directory data')
    c=Compound(data)
    require(set(c.streams)==STREAMS,'unexpected seed streams')
    require(c.root_clsid==bytes.fromhex('3a8fb774c8c8d111be1100c04fb6faf1'),'unexpected seed CLSID')
    require(sorted(c.storage_names)==sorted(['Root Entry','114','214']+['TBknd'+t for t in TABLES]),'unexpected seed storage names')
    for key,fmtid in PROPERTY_SETS.items():
        # Exactly one property, VT_I2 PID_CODEPAGE=1252. No hidden string or appended bytes.
        header=struct.pack('<I',65534)+bytes(20)+struct.pack('<I',1)+bytes.fromhex(fmtid)
        body=struct.pack('<7I',48,24,1,1,16,2,1252)
        require(c.streams[key]==header+body,'unexpected property set data')
    require(c.streams['Props14']==struct.pack('<4I',12,12,65536,0),'unexpected document properties')
    require(props(c)[37748744][1]==b'\0\0','nonempty seed title')
    require(list(variables(c,'Task'))==[(0,188743694,b'\0\0')],'seed task data')
    require(list(variables(c,'Rsc'))==[] and not any(fixed(c,'Rsc','2')[-1]),'seed resources')
    require(len(fixed(c,'Rsc'))==4 and not any(fixed(c,'Rsc')[-1][:16]),'nonempty seed resources')
    for path,blob in c.streams.items():
        wide=re.findall(rb'(?:[\x20-\x7e]\x00){4,}',blob)
        narrow=re.findall(rb'[\x20-\x7e]{4,}',blob)
        if path=='CompObj':
            require(narrow==[b'Microsoft.Project 14.0',b'MSProject.MPP14',b'MSProject.Project.9'],'unexpected producer')
        else:
            require(not narrow and all(x.decode('utf-16le')=='Standard' for x in wide),'unexpected seed text')
    return c

def source_data(folder):
    sources=defaultdict(set)
    if folder:
        paths=sorted(folder.glob('*.mpp'))
        require(bool(paths),'no local reference files found')
        for path in paths:
            data=path.read_bytes()
            xml=path.with_suffix('.xml')
            _,tokens=analyse(data,xml.read_bytes() if xml.is_file() else None)
            for k,items in tokens.items():sources[k].update(items)
            c=Compound(data)
            for t,keys in [('Task',{188743694}),('Rsc',{205520897,205520898,205521195})]:
                for _,key,x in variables(c,t,strict=False):
                    if key in keys:
                        val=x.decode('utf-16le',errors='ignore').split('\0')[0].strip()
                        if val and val.isprintable(): sources[t+'Text'].add(val)
    return sources

def expected_titles(obj):
    if obj is None:return None
    if 'rows' in obj:return {0:obj['title'],**{int(t['n']):t['name'] for t in obj['rows']}}
    return {0:obj['project']['title'],**{int(t['uid']):t['name'] for t in obj['tasks'] if t['uid']}}

def verify(data,base,ref=None,expected=None):
    c=Compound(data)
    report,_=analyse(data)
    require(not report['structural_flags'],'unexpected CFB structure')
    require(not any(t.get('nonzero') for t in report['unused'].values()),'nonzero unused bytes')
    require(set(report['directory'])=={'clsid_root'},'unexpected directory metadata')
    require(set(c.streams)==STREAMS,'unexpected stream list')
    require(c.root_clsid==base.root_clsid and sorted(c.storage_names)==sorted(base.storage_names),'unexpected directory information')
    require(report['metadata']=={'114/Props':{'Title':1}},'unexpected metadata')
    require(not report['physical_indicators'] and not report['text_indicators'],'potential sensitive text, inspect locally')
    if ref:
        matches=index_tokens({'@physical':data,**c.streams},ref)
        require(not matches,'source text match, inspect locally')
    for k in STREAMS:
        if k in PROPERTY_SETS or k in ('Props14','CompObj') or k.startswith(('114/TBkndRsc/','114/TBkndOutlCode/')):
            require(c.streams[k]==base.streams[k],'unexpected resource, code or document block')
    p,b=props(c),props(base)
    for k in p:
        if k==37748744:continue
        if k in MUTABLE:
            require(p[k][0]==b[k][0] and len(p[k][1])==len(b[k][1]),'unexpected scalar property size')
        else:require(p[k]==b[k],'unapproved property change')
    names={};checked=0;rows={}
    for t in TABLES:
        a=fixed(c,t);b2=fixed(c,t,'2')
        require(len(a)==len(b2),'fixed record counts differ')
        rows[t]=len(a)
        for uid,key,v in variables(c,t):
            checked+=1
            if t=='Task':names[uid]=text_field(v)
            if key==222298113:require(text_field(v)=='Standard','unexpected calendar name')
            if key==222298120:require(len(v)==420,'unexpected calendar extensions')
            if key==255853178:require(v==b'\xff'*4,'assignment timestamp')
            if key in (255853209,255853211):require(v==bytes(16),'unexpected assignment data')
        if t=='Task':
            require(len(a)>=5 and all(len(r)==206 and u32(r,98)==FREE for r in a[3:]),'task created time or record size')
            require(a[:3]==fixed(base,t)[:3] and b2[:3]==fixed(base,t,'2')[:3],'modified deleted task placeholders')
        if t=='Assn':
            require(all(len(r)==110 and u32(r,8)==0xffff0001 for r in a),'non-default assignment resource')
    require(names.get(0)==text_field(p[37748744][1]) and set(names)==set(range(rows['Task']-3)),'unexpected root/task names')
    if expected is not None:require(names==expected_titles(expected),'visible titles differ from expected input')
    return {**report['coverage'],'variable_fields':checked,'task_names':len(names)-1,'expected_checked':expected is not None,
            'source_terms_checked':bool(ref),'unexpected_metadata':0,'resource_names':0,'notes':0,'nonzero_unused':0}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths',nargs='+',type=pathlib.Path)
    parser.add_argument('--fixtures',type=pathlib.Path)
    parser.add_argument('--expected',type=pathlib.Path)
    parser.add_argument('--records',type=pathlib.Path,default=pathlib.Path('assets/export-mpp/0.4.3/records.js'))
    args=parser.parse_args()
    base=seed(args.records)
    terms=source_data(args.fixtures)
    expected=json.loads(args.expected.read_text()) if args.expected else None
    status=0
    for i,path in enumerate(args.paths,1):
        try:
            result=verify(path.read_bytes(),base,terms,expected)
        except (ValueError,KeyError,IndexError,OSError,struct.error) as error:
            status=1
            result={'failure':str(error) if isinstance(error,AuditError) else type(error).__name__}
        print(json.dumps({'index':i,**result}))
    return status
if __name__=='__main__':
    try:sys.exit(main())
    except (ValueError,KeyError,IndexError,OSError,struct.error) as error:
        print(json.dumps({'failure':str(error) if isinstance(error,AuditError) else type(error).__name__}))
        sys.exit(2)
