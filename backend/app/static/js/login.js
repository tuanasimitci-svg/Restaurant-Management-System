import {t as trText} from './i18n.js';
import {request,icon} from './core.js';
const form=document.getElementById('login-form'),error=document.getElementById('login-error');let busy=false;
// Account type: a two-button segmented control that fills the same "role" value the radios used to send.
const choices=[...form.querySelectorAll('.auth-seg button')];
for(const choice of choices)choice.addEventListener('click',()=>{form.role.value=choice.dataset.value;
  for(const other of choices){const on=other===choice;other.classList.toggle('is-on',on);other.setAttribute('aria-pressed',String(on));}});
// Show / hide password.
const toggle=form.querySelector('.password-toggle');
const drawToggle=shown=>{toggle.replaceChildren(icon(shown?'eye-off':'eye'));toggle.setAttribute('aria-pressed',String(shown));toggle.setAttribute('aria-label',shown?trText('Hide password'):trText('Show password'));};
toggle.addEventListener('click',()=>{const shown=form.password.type==='password';form.password.type=shown?'text':'password';drawToggle(shown);});drawToggle(false);
// Language switch without reload: the template text is retranslated by the switcher, this label here.
document.addEventListener('turquoise:language',()=>{drawToggle(form.password.type==='text');if(new URLSearchParams(location.search).has('password_changed'))error.textContent=trText('Your password was changed. Sign in with your new password.');});
form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!form.reportValidity())return;
  const submit=form.querySelector('button[type=submit]');error.textContent='';busy=true;submit.disabled=true;
  try{const result=await request('/auth/login',{method:'POST',body:{username:form.username.value.trim(),password:form.password.value,role:form.role.value}});location.assign(result.must_change_password?'/change-password':result.role==='ADMIN'?'/dashboard':'/tables');}
  catch(e){error.textContent=e.message;form.password.value='';form.password.focus();}finally{busy=false;submit.disabled=false;}});

if(new URLSearchParams(location.search).has('password_changed'))error.textContent=trText('Your password was changed. Sign in with your new password.');
