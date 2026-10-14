import {request} from './core.js';
const form=document.getElementById('password-form'),message=document.getElementById('password-message');
let busy=false;
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!form.reportValidity())return;
  if(form.new_password.value!==form.confirmation.value){message.textContent='Yeni şifreler eşleşmiyor.';return;}
  const submit=form.querySelector('button');busy=true;submit.disabled=true;message.textContent='';
  try{await request('/auth/change-password',{method:'POST',body:{current_password:form.current_password.value,new_password:form.new_password.value}});
    form.reset();location.assign('/login?password_changed=1');
  }catch(error){message.textContent=error.message;}finally{busy=false;submit.disabled=false;}
});
