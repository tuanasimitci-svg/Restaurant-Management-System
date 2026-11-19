import {request} from './core.js';
const form=document.getElementById('login-form');let busy=false;
form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!form.reportValidity())return;
  const error=document.getElementById('login-error'),submit=form.querySelector('button[type=submit]');error.textContent='';busy=true;submit.disabled=true;
  try{const result=await request('/auth/login',{method:'POST',body:{username:form.username.value.trim(),password:form.password.value,role:form.role.value}});location.assign(result.must_change_password?'/change-password':result.role==='ADMIN'?'/dashboard':'/tables');}
  catch(e){error.textContent=e.message;form.password.value='';form.password.focus();}finally{busy=false;submit.disabled=false;}});

if(new URLSearchParams(location.search).has("password_changed"))error.textContent="Your password was changed. Sign in with your new password.";
