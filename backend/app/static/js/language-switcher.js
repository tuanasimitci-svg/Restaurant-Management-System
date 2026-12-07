import {language,setLanguage,t} from './i18n.js';
const picker=document.getElementById('language-select');let dirty=false;
const markDirty=event=>{if(event.target?.closest?.('form'))dirty=true;};
document.addEventListener('input',markDirty,true);document.addEventListener('change',markDirty,true);
if(picker){picker.value=language();document.documentElement.lang=language();picker.addEventListener('change',()=>{
 if(dirty&&!window.confirm(t('You have unsaved input. Change language and reload the page?'))){picker.value=language();return;}
 setLanguage(picker.value);window.location.reload();});}
