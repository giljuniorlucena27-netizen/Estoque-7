"use strict";
(() => {
const $ = s => document.querySelector(s);
const C = window.Core;
const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = v => String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const contains=(v,q)=>norm(v).includes(norm(q));
const money = v => C.money(Number(v)||0);
const dec = v => ((Number(v)||0)/100).toFixed(2);
const today = () => C.today();
const date = v => v ? h(String(v).slice(0,10).split("-").reverse().join("/")) : "—";
const dayShift=(str,offset)=>{const d=new Date(str+"T12:00:00");d.setDate(d.getDate()+offset);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const byDate = (a,b)=>String(b.date||"").localeCompare(String(a.date||""));
const icons={
 dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 sales:'<path d="M6 7h12l1.5 14h-15L6 7Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
 stock:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9"/>',
 clients:'<circle cx="9" cy="8" r="3"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 5a3 3 0 1 1 0 6m2 3a5 5 0 0 1 4 5v2"/>',
 finance:'<path d="M3 20h18M5 16v-4m5 4V8m5 8V5m5 11V2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.2 1.2 2-3 3-2-1.2-.2-.1-1.5.6-.5 2.5h-4l-.5-2.5-1.5-.6-.2.1-2 1.2-3-3 1.2-2 .1-.2-.6-1.5L1 13v-4l2.5-.5.6-1.5-.1-.2-1.2-2 3-3 2 1.2.2.1 1.5-.6L10 0h4l.5 2.5 1.5.6.2-.1 2-1.2 3 3-1.2 2-.1.2.6 1.5L23 9v4l-2.5.5-.6 1.5Z" transform="translate(.5 1) scale(.95)"/>',
 box:'<path d="M5 6h14v14H5zM3 3h18v3H3zM9 10h6"/>'
};
const icon = name => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.box)+'</svg>';
const nav=[
 ["dashboard","Painel","VISÃO GERAL"],["sales","Vendas","OPERAÇÕES"],["stock","Estoque","PRODUTOS"],["clients","Clientes","CRM"],["finance","Financeiro","CONTABILIDADE"],["settings","Ajustes","CONFIGURAÇÕES"]
];
let db;
let startupError="";
try { db=C.load(); } catch(e){startupError=e.message||String(e);db=C.empty();}
let state={clientFilter:"all",clientSearch:"",stockSearch:"",stockFilter:"all",stockTab:"inventory",saleSearch:"",saleStatus:"all",saleStart:"",saleEnd:"",financeSearch:"",financeMode:"month",financeMonth:today().slice(0,7),financeYear:today().slice(0,4)};
let page="dashboard", timer, syncToken="", revision=null, syncMessage="";
const toast=(msg,error=false)=>{const t=$("#toast");t.textContent=msg;t.className=error?"show error":"show";clearTimeout(timer);timer=setTimeout(()=>t.className="",5500)};
const action=(name,label,id="",classes="secondary small",title="")=>'<button type="button" class="'+classes+'" data-action="'+h(name)+'"'+(id?' data-id="'+h(id)+'"':'')+(title?' title="'+h(title)+'"':'')+'>'+h(label)+'</button>';
const pill=(label,tone="")=>'<span class="pill '+tone+'">'+h(label)+'</span>';
const empty=(msg,btn="")=>'<div class="empty">'+icon("box")+'<span>'+h(msg)+'</span>'+btn+'</div>';
const table=(cols,rows)=>'<div class="table-wrap"><table role="table"><thead role="rowgroup"><tr role="row">'+cols.map(x=>'<th role="columnheader" scope="col">'+h(x)+'</th>').join("")+'</tr></thead><tbody role="rowgroup">'+rows.map(row=>'<tr role="row">'+row.map((cell,i)=>'<td role="cell" data-label="'+h(cols[i])+'">'+cell+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const metric=(label,val,foot="",tone="")=>'<div class="card"><div class="metric-label">'+h(label)+'</div><div class="metric-value '+tone+'">'+h(val)+'</div>'+(foot?'<div class="subtle">'+h(foot)+'</div>':'')+'</div>';
const mini=(label,val)=>'<div class="mini-stat"><span class="small-text muted">'+h(label)+'</span><strong>'+h(val)+'</strong></div>';
const productName=p=>[p?.brand,p?.model,p?.flavor].filter(Boolean).join(" · ");
const clientName=id=>db.clients.find(c=>c.id===id)?.name||"Venda avulsa";
const totalSale=s=>s.items.reduce((sum,i)=>sum+i.price*i.qty,0);
const totalUnits=s=>s.items.reduce((sum,i)=>sum+i.qty,0);
const saleCost=s=>s.items.reduce((sum,i)=>sum+i.cost*i.qty,0)+(s.add||0)+(s.freight||0);
const statusClient=s=>s.active?pill("Ativo","green"):s.lastDate?pill("Arquivado","amber"):pill("Sem compra confirmada");
const endMonth=m=>{const [y,mo]=m.split("-").map(Number);return m+"-"+new Date(y,mo,0).getDate()};
const period=()=>state.financeMode==="year"?[state.financeYear+"-01-01",state.financeYear+"-12-31"]:[state.financeMonth+"-01",endMonth(state.financeMonth)];
const validStock=p=>!p.archived && !p.archivedAt;
const rowText=(a,b)=>'<div class="table-main">'+h(a)+'</div>'+(b?'<div class="table-sub">'+h(b)+'</div>':'');
const seg=(key,items)=>'<div class="segmented">'+items.map(([value,label])=>'<button type="button" class="'+(state[key]===value?"active":"")+'" data-filter="'+key+'" data-value="'+value+'" aria-pressed="'+(state[key]===value)+'">'+h(label)+'</button>').join("")+'</div>';
const search=(key,placeholder)=>'<input class="search" type="search" data-state="'+key+'" value="'+h(state[key])+'" placeholder="'+h(placeholder)+'" aria-label="'+h(placeholder)+'">';
const labelInput=(label,name,value="",type="text",opt="")=>'<label>'+h(label)+'<input name="'+name+'" type="'+type+'" value="'+h(value)+'" '+opt+'></label>';
const opts=(items,current)=>items.map(([v,l])=>'<option value="'+h(v)+'" '+(String(v)===String(current)?"selected":"")+'>'+h(l)+'</option>').join("");
const fieldSelect=(label,name,items,value="")=>'<label>'+h(label)+'<select name="'+name+'">'+opts(items,value)+'</select></label>';
const note=(name,val="")=>'<label class="full">Observações<textarea name="'+name+'" rows="2">'+h(val)+'</textarea></label>';
const formFooter=(label="Salvar")=>'<div class="form-actions"><button type="button" data-action="close-dialog" class="secondary">Cancelar</button><button type="submit" class="primary">'+h(label)+'</button></div>';
function persist(next,msg="Dados salvos",allowRestore=false){if(startupError&&!allowRestore)throw Error("Dados locais inválidos. Restaure um backup antes de alterar o sistema.");if(!startupError&&JSON.stringify(C.load())!==JSON.stringify(db))throw Error("Os dados mudaram em outra aba. Recarregue a página antes de salvar.");C.validate(next);const saved=C.save(next);if(saved===false)throw Error("Não foi possível salvar neste aparelho.");db=next;startupError="";render();toast(msg);}
function dialog(title,html,onSubmit){$("#dialog-title").textContent=title;$("#dialog-body").innerHTML=html;const d=$("#dialog");if(!d.open)d.showModal();const form=d.querySelector("form");if(form&&onSubmit)form.addEventListener("submit",ev=>{ev.preventDefault();try{onSubmit(new FormData(form),form);}catch(e){toast(e.message||String(e),true);const err=form.querySelector(".form-error");if(err){err.textContent=e.message||String(e);err.hidden=false;}}});}
const close=()=>{if($("#dialog").open)$("#dialog").close()};
const finish=(next,msg)=>{persist(next,msg);close()};
function tableHistory(sales,includeCustomer=true,withActions=true){return sales.length?table([...(includeCustomer?["Cliente"]:[]),"Data","Produtos","Un.","Total","Status",...(withActions?["Ações"]:[])],sales.map(s=>[...(includeCustomer?[rowText(clientName(s.clientId),s.payment||"")]:[]),date(s.date),s.items.map(i=>h(productName(i))+" × "+i.qty).join("<br>"),h(totalUnits(s)),money(totalSale(s)),s.status==="cancelled"?pill("Cancelada","red"):pill("Confirmada","green"),...(withActions?['<div class="actions">'+action("view-sale","Ver",s.id)+(s.status==="active"?action("edit-sale","Editar",s.id)+action("cancel-sale","Cancelar",s.id,"danger small"):"")+'</div>']:[])])):empty("Nenhuma venda encontrada.");}
function dashboard(){
 const s=C.stats(db),start=dayShift(today(),-29),fin=C.finance(db,start,today()),activeSales=db.sales.filter(s=>s.status==="active"&&s.date>=start&&s.date<=today());
 const totals=Array.from({length:30},(_,i)=>activeSales.filter(s=>s.date===dayShift(start,i)).length),max=Math.max(1,...totals);
 const recent=db.sales.slice().sort(byDate).slice(0,5),low=db.products.filter(p=>validStock(p)&&p.qty<=(p.min??1)).sort((a,b)=>a.qty-b.qty);
 return '<div class="hero"><div><h2>Resumo da operação</h2><p>Acompanhe as vendas, os clientes e os resultados da loja.</p></div><div class="period">'+date(start)+' — '+date(today())+'<br>Últimos 30 dias</div></div>'+
 '<div class="metrics">'+metric("Receita de vendas",money(fin.revenue),"Integradas + legadas / 30 dias","positive")+metric("Lucro líquido",money(fin.profit),"Inclui receitas e despesas",fin.profit>=0?"positive":"negative")+metric("Clientes ativos",s.active,"Compraram nos últimos 30 dias")+metric("Unidades vendidas",s.units30,s.visits30+" vendas confirmadas")+
 metric("Novos clientes",s.newClients,"Cadastrados nos últimos 30 dias")+metric("Clientes recorrentes",s.recurring,"Ativos com compras anteriores")+metric("Clientes arquivados",s.archived,"Fora da janela de 30 dias")+metric("Estoque disponível",db.products.filter(validStock).reduce((t,p)=>t+p.qty,0),low.length+" variações em nível baixo")+'</div>'+
 '<div class="split"><div class="card"><div class="section-head"><div><h2>Vendas por dia</h2><p>Últimos 30 dias</p></div></div><div class="chart">'+totals.map((n,i)=>'<div title="'+date(dayShift(start,i))+': '+n+' vendas" style="height:'+Math.max(2,n/max*115)+'px"></div>').join("")+'</div><div class="chart-labels"><span>'+date(start)+'</span><span>'+date(today())+'</span></div></div><div class="card"><div class="section-head"><div><h2>Estoque em atenção</h2><p>Quantidade igual ou inferior ao mínimo</p></div>'+action("navigate","Estoque","stock")+'</div>'+(low.length?low.slice(0,5).map(p=>'<div class="list-row"><div class="left"><strong>'+h(p.brand+" "+p.model)+'</strong><small class="muted">'+h(p.flavor)+'</small></div>'+pill(p.qty+" un.",p.qty===0?"red":"amber")+'</div>').join(""):empty("Nenhum alerta de estoque."))+'</div></div>'+
 '<div class="card"><div class="section-head"><h2>Últimas vendas</h2>'+action("navigate","Ver todas","sales")+'</div>'+tableHistory(recent)+'</div>';
}
function clients(){
 const ss=C.stats(db);let list=db.clients.map(c=>({c,s:C.clientStats(db,c.id)})).filter(({c,s})=>contains([c.name,c.phone,c.notes].join(" "),state.clientSearch)&&({all:true,active:s.active,new:s.isNew,recurring:s.recurring,archived:!s.active&&!!s.lastDate,never:!s.lastDate}[state.clientFilter]));
 list.sort((a,b)=>String(b.s.lastDate||"").localeCompare(String(a.s.lastDate||""))||a.c.name.localeCompare(b.c.name,"pt-BR"));
 return '<div class="metrics">'+metric("Clientes ativos",ss.active)+metric("Novos cadastros",ss.newClients)+metric("Recorrentes ativos",ss.recurring)+metric("Arquivados",ss.archived,"Histórico preservado")+'</div><div class="card"><div class="section-head"><div><h2>Carteira de clientes</h2><p>Compras confirmadas nos últimos 30 dias corridos.</p></div>'+action("new-client","+ Novo cliente","","primary")+'</div><div class="toolbar">'+search("clientSearch","Buscar nome ou telefone")+'</div><div class="toolbar">'+seg("clientFilter",[["all","Todos"],["active","Ativos"],["new","Novos"],["recurring","Recorrentes"],["archived","Arquivados"],["never","Sem compra"]])+'</div>'+ (list.length?table(["Cliente","Última compra","Un. / 30 dias","Compras / 30 dias","Gasto / 30 dias","Status","Ações"],list.map(({c,s})=>[rowText(c.name,c.phone||"Sem telefone"),date(s.lastDate)+(s.daysSince!=null?'<div class="table-sub">'+h(s.daysSince+" dias atrás")+'</div>':""),h(s.units30),h(s.visits30),money(s.spent30),statusClient(s)+(s.isNew?' '+pill("Novo","green"):""),'<div class="actions">'+action("view-client","Ficha",c.id)+action("edit-client","Editar",c.id)+'</div>'])):empty("Nenhum cliente encontrado.",action("new-client","+ Cadastrar cliente")))+"</div>";
}
function clientDialog(id=""){
 const c=db.clients.find(c=>c.id===id)||{};
 dialog(id?"Editar cliente":"Novo cliente",'<form><div class="form-grid">'+labelInput("Nome","name",c.name||"","text","required maxlength=140")+labelInput("Telefone","phone",c.phone||"","tel","maxlength=35")+labelInput("Data de cadastro","createdAt",c.createdAt??(id?"":today()),"date",'max="'+today()+'"')+note("notes",c.notes)+'</div><div class="notice error form-error" hidden></div>'+formFooter("Salvar cliente")+'</form>',f=>{const data={name:f.get("name"),phone:f.get("phone"),createdAt:f.get("createdAt")||null,notes:f.get("notes")};finish(id?C.updateClient(db,id,data):C.addClient(db,data),"Cliente salvo.");});
}
function viewClient(id){
 const c=db.clients.find(x=>x.id===id);if(!c)return;
 const s=C.clientStats(db,id),legacy=c.legacy||[];
 dialog("Ficha do cliente",'<div class="stack"><div class="section-head"><div><h2>'+h(c.name)+'</h2><p>'+h(c.phone||"Sem telefone")+' · Cadastro: '+date(c.createdAt)+'</p></div>'+statusClient(s)+'</div>'+(c.notes?'<div class="notice">'+h(c.notes)+'</div>':"")+'<div class="mini-stats">'+mini("Última compra",date(s.lastDate))+mini("Dias sem comprar",s.daysSince??"—")+mini("Primeira compra",date(s.firstDate))+mini("Unidades / 30 dias",s.units30)+mini("Compras / 30 dias",s.visits30)+mini("Gasto / 30 dias",money(s.spent30))+mini("Total de unidades",s.unitsTotal)+mini("Compras totais",s.visitsTotal)+mini("Total gasto",money(s.spentTotal))+'</div><div class="section-head"><h3>Produtos dos últimos 30 dias</h3></div>'+((s.items30||[]).length?table(["Produto","Quantidade","Valor"],s.items30.map(i=>[h(productName(i)),h(i.qty),money(i.spent)])):empty("Nenhum produto comprado no período."))+
 ((legacy.length||(s.legacyDates||[]).length)?'<div class="notice warn"><strong>Histórico parcial importado</strong><br>O programa antigo guardava somente a data inicial e o contador do cartão. Não há vendas, quantidades por produto ou valores comprovados; esses registros não entram nos indicadores atuais.<br>'+legacy.map(l=>"Data inicial: "+date(l.startDate)+" · Contador antigo: "+h(l.purchases??"—")).join("<br>")+(legacy.length?"":(s.legacyDates||[]).map(date).join(", "))+'</div>':"")+
 '<div class="section-head"><h3>Histórico completo de vendas</h3></div>'+tableHistory(db.sales.filter(s=>s.clientId===id).sort(byDate),false,false)+'<div class="form-actions">'+action("edit-client","Editar cadastro",id)+action("new-sale","Registrar venda",id,"primary")+'</div></div>');
}
function inventory(){
 let prods=db.products.filter(validStock),total=prods.reduce((t,p)=>t+p.qty,0),val=prods.reduce((t,p)=>t+p.qty*p.cost,0),low=prods.filter(p=>p.qty>0&&p.qty<=(p.min??1)).length,zero=prods.filter(p=>p.qty===0).length;
 let brands=[...new Set([...(db.catalog?.brands||[]).map(b=>typeof b==="string"?b:b.name),...db.catalog?.models?.map(m=>m.brand)||[],...prods.map(p=>p.brand)])].filter(Boolean).sort();
 const tableProduct=ps=>table(["Variação","Qtd.","Mín.","Custo","Preço padrão","Ações"],ps.map(p=>[h(p.flavor),pill(p.qty+" un.",p.qty===0?"red":p.qty<=(p.min??1)?"amber":"green"),h(p.min??1),money(p.cost),money(p.price),'<div class="actions">'+action("stock-plus","+ / −",p.id)+action("edit-product","Editar",p.id)+(p.qty===0?action("archive-product","Arquivar",p.id):"")+'</div>']));
 const visibleProds=prods.filter(p=>contains(productName(p),state.stockSearch)&&({all:true,low:p.qty>0&&p.qty<=(p.min??1),zero:p.qty===0}[state.stockFilter]));
 const group=brands.map(brand=>{const models=[...new Set([...(db.catalog?.models||[]).filter(m=>m.brand===brand).map(m=>m.model),...prods.filter(p=>p.brand===brand).map(p=>p.model)])].sort();const content=models.map(model=>{const items=visibleProds.filter(p=>p.brand===brand&&p.model===model),meta=(db.catalog?.models||[]).find(m=>m.brand===brand&&m.model===model);if(!items.length&&(state.stockFilter!=="all"||(!contains(brand+" "+model,state.stockSearch))))return "";return '<details '+(state.stockSearch?"open":"")+'><summary><span>'+h(model)+'</span><span class="muted small-text">'+items.reduce((v,p)=>v+p.qty,0)+' un.</span></summary><div class="group-body"><div class="toolbar">'+action("new-variant","+ Variação",encodeURIComponent(JSON.stringify([brand,model])))+action("edit-model","Editar modelo",encodeURIComponent(JSON.stringify([brand,model])))+(meta?'<span class="muted small-text">Custo padrão '+money(meta.cost)+'</span>':"")+'</div>'+(items.length?tableProduct(items):empty("Modelo sem variações cadastradas."))+'</div></details>'}).join("");if(!content&&(state.stockFilter!=="all"||!contains(brand,state.stockSearch)))return "";return '<details '+(state.stockSearch||brands.length<3?"open":"")+'><summary><span>'+h(brand)+'</span><span class="muted small-text">'+visibleProds.filter(p=>p.brand===brand).reduce((v,p)=>v+p.qty,0)+' un.</span></summary><div class="group-body">'+content+'<div class="toolbar">'+action("new-model","+ Modelo",brand)+'</div></div></details>'}).join("");
 const history=db.movements.slice().sort(byDate).filter(m=>contains(productName(db.products.find(p=>p.id===m.productId)||m)+" "+m.reason,state.stockSearch));
 return '<div class="metrics">'+metric("Unidades em estoque",total)+metric("Valor em estoque",money(val))+metric("Estoque baixo",low)+metric("Zeradas",zero)+'</div><div class="card"><div class="section-head"><div><h2>Controle de estoque</h2><p>'+brands.length+' marcas · '+new Set([...(db.catalog?.models||[]).map(m=>m.brand+"|"+m.model),...prods.map(p=>p.brand+"|"+p.model)]).size+' modelos · '+prods.length+' variações</p></div>'+action("new-product","+ Produto","","primary")+'</div><div class="toolbar">'+seg("stockTab",[["inventory","Produtos"],["history","Movimentações"],["archived","Arquivados"]])+'</div><div class="toolbar">'+search("stockSearch","Buscar marca, modelo ou variação")+(state.stockTab==="inventory"?seg("stockFilter",[["all","Todos"],["low","Estoque baixo"],["zero","Zerados"]]):"")+'</div>'+ (state.stockTab==="inventory"?'<div class="toolbar">'+action("new-brand","+ Marca")+action("new-model","+ Modelo")+'</div><div class="groups">'+(group||empty("Nenhum produto encontrado.",action("new-product","+ Cadastrar produto")))+'</div>':state.stockTab==="history"?(history.length?table(["Data","Produto","Alteração","Motivo"],history.map(m=>[date(m.date),h(productName(m)||productName(db.products.find(p=>p.id===m.productId))||m.productId),pill((m.delta>0?"+":"")+m.delta+" un.",m.delta>0?"green":"amber"),h(m.reason)])):empty("Nenhuma movimentação registrada.")):(db.products.some(p=>!validStock(p))?table(["Produto","Quantidade","Ações"],db.products.filter(p=>!validStock(p)&&contains(productName(p),state.stockSearch)).map(p=>[h(productName(p)),h(p.qty),'<div class="actions">'+action("restore-product","Reativar",p.id)+action("stock-plus","+ / −",p.id)+'</div>'])):empty("Nenhuma variação arquivada.")))+'</div>';
}
function productDialog(id="",defaults={}){
 const p=db.products.find(x=>x.id===id)||defaults;
 const brandList=[...new Set([...(db.catalog?.brands||[]),...db.products.map(p=>p.brand)])].filter(x=>typeof x==="string");
 const modelList=[...new Set([...(db.catalog?.models||[]).map(m=>m.model),...db.products.map(p=>p.model)])];
 dialog(id?"Editar produto":"Cadastrar produto",'<form><div class="form-grid">'+labelInput("Marca","brand",p.brand||"","text","required list=brands")+labelInput("Modelo","model",p.model||"","text","required list=models")+labelInput("Variação / sabor","flavor",p.flavor||"","text","required")+(id?labelInput("Quantidade atual (alterar em + / −)","qty",p.qty||0,"number","readonly"):labelInput("Estoque inicial","qty",p.qty||0,"number","required min=0 step=1"))+labelInput("Custo unitário (R$)","cost",dec(p.cost),"number","required min=0 step=0.01")+labelInput("Preço padrão (R$)","price",dec(p.price),"number","required min=0 step=0.01")+labelInput("Quantidade mínima","min",p.min??1,"number","required min=0 step=1")+'</div><datalist id="brands">'+brandList.map(b=>'<option value="'+h(b)+'">').join("")+'</datalist><datalist id="models">'+modelList.map(m=>'<option value="'+h(m)+'">').join("")+'</datalist><div class="notice error form-error" hidden></div>'+formFooter("Salvar produto")+'</form>',f=>{const data={brand:f.get("brand"),model:f.get("model"),flavor:f.get("flavor"),qty:Number(f.get("qty")),cost:C.cents(f.get("cost")),price:C.cents(f.get("price")),min:Number(f.get("min"))};if(id)delete data.qty;const meta=(db.catalog?.models||[]).find(m=>norm(m.brand)===norm(data.brand)&&norm(m.model)===norm(data.model));if(meta&&meta.cost!==data.cost&&!confirm("Este custo é compartilhado por todas as variantes do modelo. Atualizar o custo padrão?"))return;finish(id?C.updateProduct(db,id,data):C.addProduct(db,data),"Produto salvo.");});
 const form=$("#dialog-body form");if(!id){const prefill=()=>{const meta=(db.catalog?.models||[]).find(m=>norm(m.brand)===norm(form.elements.brand.value.trim())&&norm(m.model)===norm(form.elements.model.value.trim()));if(meta){form.elements.cost.value=dec(meta.cost);form.elements.price.value=dec(meta.price);form.elements.min.value=meta.min;}};form.elements.brand.addEventListener("change",prefill);form.elements.model.addEventListener("change",prefill);}
}
function catalogDialog(kind,brand="",model=""){
 const p=(db.catalog?.models||[]).find(x=>x.brand===brand&&x.model===model)||{};
 const html=kind==="brand"?labelInput("Nome da marca","brand","","text","required maxlength=100"):labelInput("Marca","brand",brand,"text",model?"required readonly":"required")+labelInput("Modelo","model",model,"text",model?"required readonly":"required")+labelInput("Custo unitário padrão (R$)","cost",dec(p.cost),"number","required min=0 step=0.01")+labelInput("Preço padrão (R$)","price",dec(p.price),"number","required min=0 step=0.01")+labelInput("Estoque mínimo","min",p.min??1,"number","required min=0 step=1");
 dialog(kind==="brand"?"Nova marca":model?"Editar modelo":"Novo modelo",'<form><div class="form-grid">'+html+'</div><div class="notice error form-error" hidden></div>'+formFooter()+'</form>',f=>{const next=kind==="brand"?C.addCatalogBrand(db,f.get("brand")):C.upsertCatalogModel(db,{brand:f.get("brand"),model:f.get("model"),cost:C.cents(f.get("cost")),price:C.cents(f.get("price")),min:Number(f.get("min"))});finish(next,"Catálogo salvo.");});
}
function stockDialog(id){
 const p=db.products.find(x=>x.id===id);if(!p)return;
 dialog("Ajustar estoque",'<form><p>'+h(productName(p))+'<br><strong>'+p.qty+' unidades disponíveis</strong></p><div class="form-grid">'+fieldSelect("Operação","operation",[["1","Entrada de unidades"],["-1","Saída / ajuste de unidades"]],"1")+labelInput("Quantidade","qty",1,"number","required min=1 step=1")+labelInput("Data","date",today(),"date",'required max="'+today()+'"')+labelInput("Motivo","reason","","text","required maxlength=200")+'</div><div class="notice">Saídas desta tela são ajustes de estoque. Para compras de clientes use Vendas.</div><div class="notice error form-error" hidden></div>'+formFooter("Confirmar ajuste")+'</form>',f=>finish(C.adjustStock(db,id,Number(f.get("operation"))*Number(f.get("qty")),f.get("reason"),f.get("date")),"Estoque atualizado."));
}
function sales(){
 const list=db.sales.filter(s=>(state.saleStatus==="all"||s.status===state.saleStatus)&&(!state.saleStart||s.date>=state.saleStart)&&(!state.saleEnd||s.date<=state.saleEnd)&&contains(clientName(s.clientId)+" "+s.items.map(productName).join(" ")+" "+(s.payment||""),state.saleSearch)).sort(byDate);
 const active=list.filter(s=>s.status==="active");
 return '<div class="metrics">'+metric("Vendas confirmadas",active.length)+metric("Unidades vendidas",active.reduce((v,s)=>v+totalUnits(s),0))+metric("Receita",money(active.reduce((v,s)=>v+totalSale(s),0)),"No filtro atual","positive")+metric("Lucro das vendas",money(active.reduce((v,s)=>v+totalSale(s)-saleCost(s),0)))+'</div><div class="card"><div class="section-head"><div><h2>Histórico de vendas</h2><p>Editar ou cancelar recalcula estoque, financeiro e CRM.</p></div>'+action("new-sale","+ Nova venda","","primary")+'</div><div class="toolbar">'+search("saleSearch","Buscar cliente, produto ou pagamento")+seg("saleStatus",[["all","Todas"],["active","Confirmadas"],["cancelled","Canceladas"]])+'</div><div class="toolbar"><label>De<input type="date" data-state="saleStart" value="'+h(state.saleStart)+'"></label><label>Até<input type="date" data-state="saleEnd" value="'+h(state.saleEnd)+'"></label>'+action("reset-sales-filter","Limpar datas")+'</div>'+tableHistory(list)+'</div>';
}
let editingSale=null;
function saleDialog(id="",clientId=""){
 const s=db.sales.find(s=>s.id===id)||{},products=db.products.filter(validStock),clients=db.clients;
 
 if(!products.length&&!s.id){dialog("Registrar venda",empty("Cadastre um produto e seu estoque antes de registrar a venda.",action("new-product","+ Novo produto","","primary")));return;}
 editingSale=s.id?s:null;
 const list=clients.slice().sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));const selectedClient=s.id?(s.clientId||"__walkin__"):(clientId||"");
 dialog(id?"Editar venda":"Registrar venda",'<form id="sale-form"><div class="form-grid">'+'<label>Buscar cliente<input id="sale-client-search" type="search" placeholder="Nome ou telefone"></label>'+fieldSelect("Cliente","clientId",[["","Selecione cliente ou venda avulsa…"],["__walkin__","Venda avulsa (sem cliente)"],...list.map(c=>[c.id,c.name+(c.phone?" · "+c.phone:"")])],selectedClient)+labelInput("Data da venda","date",s.date||today(),"date",'required max="'+today()+'"')+fieldSelect("Pagamento","payment",[["","Não informado"],["Pix","Pix"],["Dinheiro","Dinheiro"],["Cartão de crédito","Cartão de crédito"],["Cartão de débito","Cartão de débito"],["Outro","Outro"]],s.payment||"")+'</div><div class="section-head"><h3>Produtos</h3>'+action("add-line","+ Adicionar item")+'</div><label>Buscar produto<input id="sale-product-search" type="search" placeholder="Marca, modelo ou sabor"></label><div id="sale-lines" class="line-items"></div><div class="form-grid">'+labelInput("Custo adicional total (R$)","add",dec(s.add),"number","required min=0 step=0.01")+labelInput("Frete (custo total, R$)","freight",dec(s.freight),"number","required min=0 step=0.01")+note("notes",s.notes)+'</div><div class="mini-stats" id="sale-totals"></div><div class="notice">Ao confirmar, estoque e indicadores são atualizados juntos.</div><div class="notice error form-error" hidden></div>'+formFooter(id?"Salvar alterações":"Confirmar venda")+'</form>',(f,form)=>{

 if(!f.get("clientId"))throw Error("Selecione um cliente ou escolha venda avulsa.");
 const items=[...form.querySelectorAll(".line-item")].map(r=>({productId:r.querySelector("[name=productId]").value,qty:Number(r.querySelector("[name=qty]").value),price:C.cents(r.querySelector("[name=price]").value)}));
 if(items.some(i=>!i.productId))throw Error("Selecione o produto em cada item.");
 finish(C.saveSale(db,{...(id?{id}:{}),clientId:f.get("clientId")==="__walkin__"?null:f.get("clientId"),date:f.get("date"),payment:f.get("payment"),notes:f.get("notes"),add:C.cents(f.get("add")),freight:C.cents(f.get("freight")),items}),id?"Venda atualizada.":"Venda registrada.");
 });
 $("#sale-client-search").addEventListener("input",e=>{const select=$("#sale-form").elements.clientId,chosen=select.value;select.innerHTML=opts([["","Selecione cliente ou venda avulsa…"],["__walkin__","Venda avulsa (sem cliente)"],...list.filter(c=>contains(c.name+" "+c.phone,e.target.value)||c.id===chosen).map(c=>[c.id,c.name+(c.phone?" · "+c.phone:"")])],chosen);});
 $("#sale-product-search").addEventListener("input",()=>{document.querySelectorAll("#sale-lines [name=productId]").forEach(select=>refreshSaleProducts(select));});
 $("#sale-form").addEventListener("input",saleTotals);
 $("#sale-form").addEventListener("change",e=>{if(e.target.name==="productId"){const p=db.products.find(p=>p.id===e.target.value),price=e.target.closest(".line-item").querySelector("[name=price]");price.value=dec(p?.price);saleTotals();}});
 (s.items||[{}]).forEach(addSaleLine);
}
function refreshSaleProducts(select){const q=$("#sale-product-search")?.value||"",selected=select.value;const ps=db.products.filter(p=>(validStock(p)||p.id===selected||(editingSale?.items||[]).some(i=>i.productId===p.id))&&(contains(productName(p),q)||p.id===selected));select.innerHTML=opts([["","Selecione…"],...ps.map(p=>[p.id,productName(p)+" ("+(p.qty+(editingSale?.items||[]).filter(i=>i.productId===p.id).reduce((v,i)=>v+i.qty,0))+" disp.)"])],selected);}
function addSaleLine(item={}){
 const list=$("#sale-lines");if(!list)return;
 const ps=db.products.filter(p=>validStock(p)||p.id===item.productId||(editingSale?.items||[]).some(i=>i.productId===p.id));
 const row=document.createElement("div");row.className="line-item";
 row.innerHTML=fieldSelect("Produto","productId",[["","Selecione…"],...ps.map(p=>[p.id,productName(p)+" ("+(p.qty+(editingSale?.items||[]).filter(i=>i.productId===p.id).reduce((v,i)=>v+i.qty,0))+" disp.)"])],item.productId||"")+labelInput("Qtd.","qty",item.qty||1,"number","required min=1 step=1")+labelInput("Preço un. (R$)","price",dec(item.price),"number","required min=0 step=0.01")+action("remove-line","×","","danger","Remover item");
 list.append(row);refreshSaleProducts(row.querySelector("[name=productId]"));saleTotals();
}
function saleTotals(){
 const f=$("#sale-form"),t=$("#sale-totals");if(!f||!t)return;
 let units=0,revenue=0,cost=0;
 f.querySelectorAll(".line-item").forEach(r=>{const pid=r.querySelector("[name=productId]").value,q=Number(r.querySelector("[name=qty]").value)||0,price=Number(r.querySelector("[name=price]").value)||0,p=db.products.find(p=>p.id===pid),old=(editingSale?.items||[]).find(i=>i.productId===pid);units+=q;revenue+=Math.round(price*100)*q;cost+=(old?.cost??p?.cost??0)*q;});
 cost+=Math.round((Number(f.elements.add.value)||0)*100)+Math.round((Number(f.elements.freight.value)||0)*100);
 t.innerHTML=mini("Unidades",units)+mini("Total da venda",money(revenue))+mini("Lucro estimado",money(revenue-cost));
}
function viewSale(id){
 const s=db.sales.find(s=>s.id===id);if(!s)return;
 dialog("Detalhes da venda",'<div class="stack"><div class="section-head"><div><h2>'+h(clientName(s.clientId))+'</h2><p>'+date(s.date)+' · '+h(s.payment||"Não informado")+'</p></div>'+(s.status==="active"?pill("Confirmada","green"):pill("Cancelada","red"))+'</div><div class="mini-stats">'+mini("Receita",money(totalSale(s)))+mini("Custo total",money(saleCost(s)))+mini("Lucro",money(totalSale(s)-saleCost(s)))+'</div>'+table(["Produto","Un.","Preço un.","Custo un."],s.items.map(i=>[h(productName(i)),h(i.qty),money(i.price),money(i.cost)]))+'<div class="notice">Adicional: '+money(s.add)+' · Frete: '+money(s.freight)+'</div>'+(s.notes?'<p>'+h(s.notes)+'</p>':"")+'<div class="form-actions">'+(s.status==="active"?action("edit-sale","Editar venda",id)+action("cancel-sale","Cancelar venda",id,"danger"):action("close-dialog","Fechar"))+'</div></div>');
}
function finance(){
 const [start,end]=period(),fin=C.finance(db,start,end),annual=C.finance(db,start.slice(0,4)+"-01-01",start.slice(0,4)+"-12-31");
 const entries=[...fin.sales.filter(s=>contains(clientName(s.clientId)+" "+s.items.map(productName).join(" "),state.financeSearch)).map(s=>({date:s.date,description:"Venda · "+clientName(s.clientId),description2:s.items.map(i=>productName(i)+" × "+i.qty).join(", "),origin:"Venda integrada",in:totalSale(s),out:saleCost(s),actions:action("view-sale","Ver",s.id)})),
 ...fin.entries.filter(e=>contains(e.description+" "+e.category,state.financeSearch)).map(e=>({date:e.date,description:e.description,description2:e.category,origin:e.type==="income"?"Outra receita":"Despesa",in:e.type==="income"?e.amount:0,out:e.type==="expense"?e.amount:0,actions:action("edit-entry","Editar",e.id)+action("delete-entry","Excluir",e.id,"danger small")})),
 ...fin.legacyEntries.filter(e=>contains(e.product,state.financeSearch)).map(e=>({date:e.date,description:e.product,description2:"Custo "+money(e.cost)+" · Adicional "+money(e.add)+" · Frete "+money(e.freight),origin:"Legado financeiro",in:e.sale,out:e.cost+e.add+e.freight,actions:action("edit-legacy","Editar",e.id)+action("delete-legacy","Excluir",e.id,"danger small")}))].sort(byDate);
 return '<div class="card"><div class="section-head"><div><h2>Resultado financeiro</h2><p>Vendas integradas, receitas e despesas manuais e registros antigos.</p></div>'+action("new-entry","+ Lançamento","","primary")+'</div><div class="toolbar">'+seg("financeMode",[["month","Mensal"],["year","Anual"]])+(state.financeMode==="month"?'<label>Mês<input type="month" value="'+h(state.financeMonth)+'" data-state="financeMonth"></label>':'<label>Ano<input type="number" min="1900" max="9999" step="1" value="'+h(state.financeYear)+'" data-state="financeYear"></label>')+'<span class="muted small-text">'+date(start)+' a '+date(end)+'</span></div>'+
 '<div class="metrics">'+metric("Receita de vendas",money(fin.revenue),"Integradas + legadas","positive")+metric("Outras receitas",money(fin.otherIncome))+metric("Custo das vendas",money(fin.cost),"Inclui adicional e frete")+metric("Despesas manuais",money(fin.expenses))+metric("Lucro líquido",money(fin.profit),"Receitas − custos − despesas",fin.profit>=0?"positive":"negative")+'</div><div class="section-head"><h3>Acumulado anual · '+h(start.slice(0,4))+'</h3></div><div class="mini-stats">'+mini("Receitas",money(annual.revenue+annual.otherIncome))+mini("Custos e despesas",money(annual.cost+annual.expenses))+mini("Lucro",money(annual.profit))+'</div></div>'+
 '<div class="card" style="margin-top:15px"><div class="section-head"><h2>Lançamentos do período</h2></div><div class="toolbar">'+search("financeSearch","Buscar lançamento ou produto")+'</div>'+(entries.length?table(["Data","Descrição","Origem","Entrada","Custo / saída","Resultado","Ações"],entries.map(e=>[date(e.date),rowText(e.description,e.description2),h(e.origin),money(e.in),money(e.out),'<strong style="color:var(--'+(e.in>=e.out?"green":"red")+')">'+money(e.in-e.out)+'</strong>','<div class="actions">'+e.actions+'</div>'])):empty("Nenhum lançamento no período."))+'</div>'+
 ((db.financeCatalog||[]).length?'<div class="card" style="margin-top:15px"><div class="section-head"><div><h2>Catálogo da contabilidade antiga</h2><p>Valores preservados como referência; não representam saldo de estoque.</p></div></div>'+table(["Produto","Custo","Venda","Adicional"],db.financeCatalog.map(p=>[h(p.name),money(p.cost),money(p.sale),money(p.add)]))+'</div>':"");
}
function entryDialog(id=""){
 const e=db.entries.find(e=>e.id===id)||{};
 dialog(id?"Editar lançamento":"Novo lançamento",'<form><div class="form-grid">'+fieldSelect("Tipo","type",[["income","Outra receita"],["expense","Despesa"]],e.type||"expense")+labelInput("Data","date",e.date||today(),"date","required")+labelInput("Descrição","description",e.description||"","text","required maxlength=200")+labelInput("Categoria","category",e.category||"","text","maxlength=100")+labelInput("Valor (R$)","amount",dec(e.amount),"number","required min=0 step=0.01")+note("notes",e.notes)+'</div><div class="notice">Não use este formulário para registrar vendas de produtos: use Vendas para integrar os três módulos.</div><div class="notice error form-error" hidden></div>'+formFooter("Salvar lançamento")+'</form>',f=>finish(C.saveEntry(db,{...(id?{id}:{}),type:f.get("type"),date:f.get("date"),description:f.get("description"),category:f.get("category"),amount:C.cents(f.get("amount")),notes:f.get("notes")}),"Lançamento salvo."));
}
function legacyDialog(id){const e=db.legacyEntries.find(e=>e.id===id);if(!e)return;dialog("Editar lançamento legado",'<form><div class="form-grid">'+labelInput("Produto","product",e.product,"text","required")+labelInput("Data","date",e.date,"date","required")+["cost","sale","add","freight"].map((k,i)=>labelInput(["Custo (R$)","Venda (R$)","Adicional (R$)","Frete (R$)"][i],k,dec(e[k]),"number","required step=0.01")).join("")+'</div><div class="notice">Dados históricos isolados: a correção financeira não altera estoque nem compras de clientes.</div><div class="notice error form-error" hidden></div>'+formFooter()+'</form>',f=>finish(C.saveLegacyEntry(db,{id,product:f.get("product"),date:f.get("date"),cost:C.legacyCents(f.get("cost")),sale:C.legacyCents(f.get("sale")),add:C.legacyCents(f.get("add")),freight:C.legacyCents(f.get("freight"))}),"Lançamento histórico atualizado."));}
function settings(){
 return '<div class="stack"><div class="card"><div class="section-head"><div><h2>Backup geral</h2><p>Proteja os dados antes de importar ou trocar de dispositivo.</p></div></div><div class="mini-stats">'+mini("Clientes",db.clients.length)+mini("Produtos",db.products.length)+mini("Vendas",db.sales.length)+'</div><div class="toolbar">'+action("export","Baixar backup JSON","","primary")+'</div><div class="notice">Os dados são locais e privados neste navegador. O backup inclui cadastros, vendas, produtos, movimentações e lançamentos.</div></div>'+
 '<div class="card"><div class="section-head"><div><h2>Importar dados</h2><p>Importação dos backups originais ou de uma cópia do novo sistema.</p></div></div><form id="import-form"><div class="form-grid">'+fieldSelect("Tipo de backup","kind",[["auto","Detectar automaticamente"],["stock","Estoque original"],["finance","Contabilidade original"],["clients","Clientes / fidelidade original"],["full","Restaurar backup geral"]],"auto")+'<label>Arquivo JSON ou CSV<input name="file" type="file" accept=".json,.csv,application/json,text/csv" required></label></div><div class="notice warn">O sistema conserva o histórico legado sem inventar vendas. A restauração geral substitui os dados atuais após confirmação.</div><button type="submit" class="primary">Importar arquivo</button></form></div>'+
 '<div class="card"><div class="section-head"><div><h2>Sincronização online</h2><p>Configuração opcional do servidor privado deste sistema.</p></div>'+pill(revision===null?"Não conectado":"Revisão "+revision,revision===null?"":"green")+'</div><div class="notice">Disponível quando hospedado com o servidor de sincronização e HTTPS (exceto localhost para teste). A chave fica apenas na memória da sessão.</div><label style="margin-top:13px">Chave do servidor<input id="sync-token" type="password" autocomplete="off" placeholder="Chave de acesso configurada no servidor" value="'+h(syncToken)+'"></label><div class="toolbar" style="margin-top:14px">'+action("sync-get","Verificar / baixar dados")+action("sync-put","Enviar dados locais","","primary")+'<span class="muted small-text" id="sync-msg">'+h(syncMessage)+'</span></div></div>'+
 '<div class="card"><div class="section-head"><div><h2>Instalar como aplicativo</h2><p>Use pelo celular ou computador.</p></div></div><p class="muted small-text">No iPhone, abra o endereço em Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”. No Android ou computador, abra o menu do navegador e escolha Instalar aplicativo, quando disponível.</p><div class="notice">O aplicativo funciona localmente e pode ser usado offline após o primeiro carregamento. A instalação e a sincronização exigem hospedagem compatível.</div></div></div>';
}
function exportInvalid(){const blob=new Blob([localStorage.getItem(C.KEY)||""],{type:"text/plain"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="monkey-dados-locais-invalidos.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function exportBackup(d=db,filename="monkey-gestao-backup-"+today()+".json"){
 const blob=new Blob([JSON.stringify(d,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function importForm(ev){
 ev.preventDefault();const data=new FormData(ev.target),file=data.get("file"),kind=data.get("kind");
 if(!file||!file.size)return;
 try{const text=await file.text();let raw;try{raw=JSON.parse(text.replace(/^\uFEFF/,""));}catch{raw=text;}
 const full=kind==="full"||raw?.schema===1;
 if(full&&!confirm("Restaurar o backup geral e substituir os dados atuais? Uma cópia dos dados atuais será baixada antes."))return;
 const next=C.importData(db,raw,full?"full":kind);
 if(full){if(startupError)exportInvalid();else exportBackup();}
 persist(next,"Backup importado com sucesso.",full);
 }catch(e){toast(e.message||String(e),true);}
}
async function sync(mode){
 const input=$("#sync-token");
 if(input)syncToken=input.value.trim();
 if(!syncToken){toast("Informe a chave do servidor.",true);return;}
 if(location.protocol!=="https:"&&!["localhost","127.0.0.1","[::1]"].includes(location.hostname)){toast("Sincronização exige HTTPS.",true);return;}
 const msg=$("#sync-msg");if(msg)msg.textContent="Consultando servidor…";
 try{
 const headers={Authorization:"Bearer "+syncToken,"Content-Type":"application/json"};
 if(mode==="get"){
 const response=await fetch("/api/state",{method:"GET",headers,cache:"no-store"});if(!response.ok)throw Error("Servidor recusou acesso (HTTP "+response.status+").");
 const body=await response.json();if(!Number.isInteger(body.revision)||body.revision<0)throw Error("Resposta de sincronização inválida.");
 if(body.data!==null){C.validate(body.data);if(JSON.stringify(body.data)!==JSON.stringify(db)){if(!confirm("O servidor possui dados diferentes. Baixar os dados e substituir a cópia local? Um backup local será baixado antes.")){syncMessage="Download cancelado; as revisões permanecem separadas.";render();return;}exportBackup();persist(body.data,"Dados remotos baixados.");}}
 revision=body.revision;syncMessage=body.data===null?"Servidor vazio. Você pode enviar a primeira cópia.":"Cópia local verificada.";
 }else{
 if(revision===null)throw Error("Verifique o servidor antes de enviar.");
 if(!confirm("Enviar esta cópia local ao servidor privado? A revisão será validada para evitar conflitos."))return;
 const response=await fetch("/api/state",{method:"PUT",headers,body:JSON.stringify({revision,data:db}),cache:"no-store"});
 if(response.status===409){revision=null;throw Error("Conflito: outro dispositivo enviou dados. Verifique e baixe a versão remota antes de tentar novamente. A cópia local foi preservada.");}
 if(!response.ok)throw Error("Não foi possível enviar (HTTP "+response.status+").");
 const body=await response.json();if(!Number.isInteger(body.revision)||body.revision<0)throw Error("Resposta de sincronização inválida.");
 revision=body.revision;syncMessage="Cópia enviada ao servidor.";
 toast(syncMessage);
 }
 }catch(e){syncMessage=e.message||String(e);toast(syncMessage,true)}finally{render();}
}
const pages={dashboard,clients,stock:inventory,sales,finance,settings};
function render(){
 page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):"dashboard";
 const item=nav.find(n=>n[0]===page);
 $("#nav").innerHTML=nav.map(([id,label])=>'<a href="#'+id+'" class="'+(page===id?"active":"")+'" '+(page===id?'aria-current="page"':'')+'>'+icon(id)+h(label)+'</a>').join("");
 $("#page-title").textContent=item[1];$("#crumb").textContent=item[2];$("#current-date").textContent=new Date(today()+"T12:00:00").toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
 $("#view").innerHTML=(startupError?'<div class="notice error" style="margin-bottom:15px">Dados locais inválidos. Importar somente uma cópia válida após guardar os dados anteriores. '+h(startupError)+'</div>':"")+pages[page]();
 $("#import-form")?.addEventListener("submit",importForm);
}
function navigate(p){if(location.hash==="#"+p)render();else location.hash=p;}
function doAction(a,id,button){
 switch(a){
 case "navigate":navigate(id);break;
 case "close-dialog":close();break;
 case "new-client":clientDialog();break;
 case "edit-client":clientDialog(id);break;
 case "view-client":viewClient(id);break;
 case "new-product":productDialog();break;
 case "edit-product":productDialog(id);break;
 case "new-brand":catalogDialog("brand");break;
 case "new-model":catalogDialog("model",id||"");break;
 case "edit-model":{const [b,m]=JSON.parse(decodeURIComponent(id));catalogDialog("model",b,m);break;}
 case "new-variant":{const [brand,model]=JSON.parse(decodeURIComponent(id)),p=(db.catalog?.models||[]).find(m=>m.brand===brand&&m.model===model)||{};productDialog("",{brand,model,cost:p.cost,min:p.min,price:p.price});break;}
 case "stock-plus":stockDialog(id);break;
 case "archive-product":if(confirm("Arquivar esta variação zerada? O histórico será mantido."))persist(C.archiveProduct(db,id),"Produto arquivado.");break;
 case "restore-product":if(confirm("Reativar esta variação?"))persist(C.updateProduct(db,id,{archived:false}),"Produto reativado.");break;
 case "new-sale":saleDialog("",id);break;
 case "view-sale":viewSale(id);break;
 case "edit-sale":saleDialog(id);break;
 case "cancel-sale":if(confirm("Cancelar esta venda? O estoque será devolvido e os indicadores serão recalculados."))finish(C.cancelSale(db,id),"Venda cancelada e estoque restaurado.");break;
 case "add-line":addSaleLine();break;
 case "remove-line":if($("#sale-lines").children.length>1){button.closest(".line-item").remove();saleTotals();}else toast("A venda deve ter ao menos um item.",true);break;
 case "reset-sales-filter":state.saleStart=state.saleEnd="";render();break;
 case "new-entry":entryDialog();break;
 case "edit-entry":entryDialog(id);break;
 case "delete-entry":if(confirm("Excluir este lançamento?"))persist(C.deleteEntry(db,id),"Lançamento excluído.");break;
 case "edit-legacy":legacyDialog(id);break;
 case "delete-legacy":if(confirm("Excluir este lançamento antigo?"))persist(C.deleteLegacyEntry(db,id),"Lançamento excluído.");break;
 case "export":if(startupError){exportInvalid();toast("Dados locais originais baixados.");}else{exportBackup();toast("Backup baixado.");}break;
 case "sync-get":sync("get");break;
 case "sync-put":sync("put");break;
 }
}
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.filter){if(b.dataset.filter==="financeMode"&&b.dataset.value==="year")state.financeYear=state.financeMonth.slice(0,4);state[b.dataset.filter]=b.dataset.value;render();return;}
 if(b.dataset.action){try{doAction(b.dataset.action,b.dataset.id||"",b)}catch(err){toast(err.message||String(err),true);}}
});
document.addEventListener("input",e=>{
 if(e.target.id==="sync-token"){syncToken=e.target.value;revision=null;return;}
 const key=e.target.dataset.state;if(!key||e.target.type!=="search")return;
 state[key]=e.target.value;const pos=e.target.selectionStart;render();const el=document.querySelector('[data-state="'+key+'"]');el?.focus();try{el.setSelectionRange(pos,pos);}catch{}
});
document.addEventListener("change",e=>{
 const key=e.target.dataset.state;if(!key||e.target.type==="search")return;
 let v=e.target.value;if(key==="financeYear"&&(!/^\d{4}$/.test(v)||Number(v)<1900))return;if(key==="financeMonth"&&!v)return;
 state[key]=v;if(key==="financeMonth")state.financeYear=v.slice(0,4);render();
});
$("#dialog-close").addEventListener("click",close);
window.addEventListener("hashchange",()=>{close();render();window.scrollTo(0,0);});
window.addEventListener("storage",e=>{if(e.key!==C.KEY)return;close();try{db=C.load();startupError="";revision=null;render();toast("Dados atualizados por outra aba.");}catch(err){startupError=err.message;render();}});
window.addEventListener("online",()=>{$("#local-status").textContent="Dados neste dispositivo"});
window.addEventListener("offline",()=>{$("#local-status").textContent="Offline · dados locais"});
if(!navigator.onLine)$("#local-status").textContent="Offline · dados locais";
render();
if("serviceWorker" in navigator && (location.protocol==="https:"||["localhost","127.0.0.1"].includes(location.hostname)))navigator.serviceWorker.register("./sw.js").catch(console.warn);
})();
