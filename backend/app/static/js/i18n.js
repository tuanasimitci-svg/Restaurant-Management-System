import {TR} from './translations.js';
let selected=null;
export function language(){
 if(selected)return selected;
 try {const cookie=globalThis.document?.cookie?.split('; ').find(x=>x.startsWith('turquoise_language='))?.split('=')[1];if(cookie==='tr'||cookie==='en')return cookie;
 const saved=globalThis.localStorage?.getItem('turquoise_language');return saved==='tr'?'tr':'en';}catch{return 'en';}
}
export const locale=()=>language()==='tr'?'tr-TR':'en-US';
export function setLanguage(value){if(!['en','tr'].includes(value))throw new Error('Unsupported language');selected=value;
 try{globalThis.localStorage?.setItem('turquoise_language',value);}catch{}
 if(globalThis.document&&'cookie' in globalThis.document)globalThis.document.cookie=`turquoise_language=${value}; Path=/; SameSite=Lax; Max-Age=31536000`;
}
export function t(key,values=[]){if(key==null)return key;const text=language()==='tr'?(TR[key]??key):key;return String(text).replace(/\{(\d+)\}/g,(all,i)=>values[Number(i)]===undefined?all:String(values[Number(i)]));}
