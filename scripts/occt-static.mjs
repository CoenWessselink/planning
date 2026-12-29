// Pinned occt-import-js 0.0.23 uses Embind's dynamic code generation by default.
// Replace only the marshalling wrappers with static closures, so the browser
// can enforce script-src 'self' 'wasm-unsafe-eval' without permitting JS eval.
export function staticOCCT(source) {
  function replace(begin, end, body) {
    const i=source.indexOf(begin), j=source.indexOf(end,i);
    if(i===-1||j<=i)throw new Error('Review the pinned OCCT bindings before upgrading.');
    source=source.slice(0,i)+body+source.slice(j);
  }
  replace('function newFunc(constructor,argumentList)', 'var ensureOverloadTable=',`
function craftInvokerFunction(humanName,argTypes,classType,call,target,isAsync){
  if(isAsync)throw new Error("Async OCCT bindings are not supported");
  const method=argTypes[1]!==null&&classType!==null;
  const needsStack=usesDestructorStack(argTypes);
  return createNamedFunction(humanName,function(...args){
    const stack=needsStack?[]:null, cleanup=[], packed=[target];
    try{
      for(let i=method?1:2;i<argTypes.length;i++){
        const type=argTypes[i], value=type.toWireType(stack,i===1?this:args[i-2]);
        packed.push(value);
        if(!stack&&type.destructorFunction)cleanup.push([type.destructorFunction,value]);
      }
      const result=call(...packed);
      if(argTypes[0].name!=="void")return argTypes[0].fromWireType(result);
    }finally{
      if(stack)runDestructors(stack);
      else for(const [del,item] of cleanup)del(item);
    }
  });
}
`);
  replace('var emval_get_global=','var __emval_get_global=','var emval_get_global=()=>globalThis;');
  replace('var __emval_get_method_caller=','var __emval_get_property=',`
var __emval_get_method_caller=(count,typesPtr,kind)=>{
  const [ret,...types]=emval_lookupTypes(count,typesPtr);
  return emval_addMethodCaller((obj,fn,dtor,ptr)=>{
    const args=types.map(t=>{const v=t.readValueFromPointer(ptr);ptr+=t.argPackAdvance;return v;});
    const v=kind===1?Reflect.construct(fn,args):fn.apply(obj,args);
    if(!ret.isVoid)return emval_returnValue(ret,dtor,v);
  });
};
`);
  return source;
}
