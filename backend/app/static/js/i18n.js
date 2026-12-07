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
 // Screens redraw themselves on this event, so the language changes without a page reload.
 if(typeof globalThis.document?.dispatchEvent==='function'&&typeof CustomEvent==='function')globalThis.document.dispatchEvent(new CustomEvent('turquoise:language',{detail:value}));
}
export function t(key,values=[]){if(key==null)return key;const text=language()==='tr'?(TR[key]??key):key;return String(text).replace(/\{(\d+)\}/g,(all,i)=>values[Number(i)]===undefined?all:String(values[Number(i)]));}
// Labels defined once at module load are translated when read, so a language switch reaches them too.
// Product names: the Turkish name in Turkish when one is set, otherwise the English (stored) name.
export function itemName(row){if(!row)return '';return language()==='tr'&&row.item_name_tr?row.item_name_tr:(row.item_name??'');}
export function translatedMap(source){return new Proxy(source,{get(target,key,receiver){const value=Reflect.get(target,key,receiver);return typeof value==='string'?t(value):value;}});}
export function translatedLabels(list){return new Proxy(list,{get(target,key,receiver){const value=Reflect.get(target,key,receiver);
 return typeof key==='string'&&/^\d+$/.test(key)&&value&&typeof value==='object'&&typeof value.label==='string'?{...value,label:t(value.label)}:value;}});}
