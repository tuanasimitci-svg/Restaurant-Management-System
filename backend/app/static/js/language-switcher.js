import {language,setLanguage,t} from './i18n.js';
// Server-rendered text carries its English key in data-i18n / data-i18n-aria, so it can be translated in place.
export function applyStaticTranslations(root=document){
 document.documentElement.lang=language();
 for(const node of root.querySelectorAll('[data-i18n]'))node.textContent=t(node.dataset.i18n);
 for(const node of root.querySelectorAll('[data-i18n-aria]'))node.setAttribute('aria-label',t(node.dataset.i18nAria));
 for(const button of root.querySelectorAll('.lang-seg button')){const on=button.dataset.lang===language();button.classList.toggle('is-on',on);button.setAttribute('aria-pressed',String(on));}
}
for(const button of document.querySelectorAll('.lang-seg button'))button.addEventListener('click',()=>{
 if(button.dataset.lang===language())return;
 setLanguage(button.dataset.lang);applyStaticTranslations();
});
applyStaticTranslations();
