import { tr } from "../i18n";
import {useState} from "react";

export default function AdminPanel(){
  const [name,setName]=useState("");
  const [amount,setAmount]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function run(operation:string){
    if(!name.trim()||busy)return;
    if(operation==="ban"&&!window.confirm(tr("Bannir ")+name+tr(" du casino ?")))return;
    setBusy(true);
    try{
      const response=await fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json","X-Dysino":"1"},
        body:JSON.stringify({name,amount:Number(amount),operation})});
      const p=await response.json();
      setMessage(p.error??p.name+" · "+p.chips+tr(" jetons · ")+(p.wins??0)+tr(" victoires · ")+(p.losses??0)+tr(" défaites · ")+(p.draws??0)+tr(" égalités · ")+(operation==="ban"?tr("Banni"):operation==="unban"?tr("Débanni"):operation==="credit"?tr("Crédit ajouté"):tr("Profil")));
      if(response.ok)setAmount("");
    }catch{setMessage(tr("Administration indisponible"))}
    finally{setBusy(false)}
  }
  return <details>
    <summary>{tr("Administration")}</summary>
    <label>{tr("Pseudo")}<input maxLength={20} value={name} onChange={e=>setName(e.target.value)}/></label>
    <div className="hall-presets">
      <button disabled={busy} onClick={()=>run("stats")}>{tr("Consulter")}</button>
      <button disabled={busy} onClick={()=>run("ban")}>{tr("Bannir")}</button>
      <button disabled={busy} onClick={()=>run("unban")}>{tr("Débannir")}</button>
    </div>
    <label>{tr("Jetons à ajouter")}<input type="number" min="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    <button disabled={busy||!Number.isSafeInteger(+amount)||+amount<=0} onClick={()=>run("credit")}>{tr("Créditer")}</button>
    <p role="status">{message}</p>
  </details>;
}