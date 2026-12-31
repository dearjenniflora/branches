// Use the shared account form. No credentials are passed to invitation handlers.
import {openAccount} from "../christmas/account.js?v=14";

export async function signInFirst(host, cancel, intent, description, resume) {
  if (!host.isConnected) return;
  await openAccount(host,null,null,()=>{
    if(host.isConnected)resume();
  },{intent,cancel,entry:false});
  if (!host.isConnected) return;
  const form=host.querySelector("#postal-auth");
  if (!form) return;
  host.querySelector("#postal-member").previousElementSibling.textContent=description;
  form.elements.username.type="email";
  form.querySelector("button[type=submit]").textContent="登录 / 自动注册";
  form.querySelector("button[type=submit]").classList.add("primary");
}
