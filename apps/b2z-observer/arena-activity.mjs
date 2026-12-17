/** The Index describes the request. Only a matching verified receipt describes its outcome. */
import {hex} from '@dtr/timeline-runtime/protocol/bytes';
import {decodeReservoirLedgerMemo} from '../../packages/protocol/reservoir.mjs';
import {screenDirection} from '../../packages/protocol/context-structures.mjs';
import {accountColor,canonicalAccount} from './identity.mjs';

export const ACTIVITY_LIMIT = 32;
function request(c) {
  switch (c.kind) {
    case 'new': return 'Build Cannon';
    case 'fire': return 'Fire Cannon #'+c.cannon;
    case 'move_cannon': return 'Move Cannon #'+c.cannon;
    case 'deflect': return 'Build Diverter';
    case 'deflector_move': return 'Move Diverter #'+c.id;
    case 'deflector_reorient': return 'Turn Diverter #'+c.id+' '+screenDirection(c.orientation);
    case 'reservoir': return 'Build Reservoir';
    case 'angle': return 'Launch';
    case 'move': return 'Move Cannon';
  }
}

function outcome(entry, receipt, cursor) {
  if (!receipt) return entry.position >= cursor ? 'Pending at verified head' : 'Outcome unknown';
  const t = receipt.transfer;
  if (!t) return 'Outcome unknown';
  if (receipt.position !== entry.position || receipt.account !== entry.account || receipt.amount !== entry.amount ||
      Object.keys(entry.transfer).some(k => t[k] !== entry.transfer[k])) throw Error('Activity transfer mismatch');
  switch (receipt.status) {
    case 'rejected': return 'Rejected';
    case 'applied': return 'Applied';
    case 'partially_applied': return 'Partially applied';
    default: return 'Outcome unknown';
  }
}

export function activityRows(transactions, recipient, {receipts, annotations, cursor}) {
  if (typeof cursor !== 'bigint' || cursor < 0n || canonicalAccount(recipient) !== recipient ||
      transactions.length > ACTIVITY_LIMIT) throw Error('Activity scope');
  const rows = new Map();
  for (const {id:position, transaction:tx} of transactions) {
    const transfer = tx.operation.Transfer;
    if (!transfer || transfer.to !== recipient || transfer.from === recipient || transfer.amount.e8s === 0n) continue;
    const memo = tx.icrc1_memo[0] ?? null;
    let decoded;
    try { decoded = decodeReservoirLedgerMemo(tx.memo, memo); } catch { continue; }
    const action = request(decoded.command);
    if (!action) continue;
    const time = tx.timestamp[0]?.timestamp_nanos;
    if (typeof position !== 'bigint' || position < 0n || typeof time !== 'bigint') throw Error('Activity coordinates');
    const entry = {position, time, action, account:canonicalAccount(transfer.from), amount:transfer.amount.e8s,
      transfer:{to:recipient, spender:transfer.spender[0] ?? null, fee:transfer.fee.e8s, ledger_recorded_ns:time,
        created_at_ns:tx.created_at_time[0]?.timestamp_nanos ?? null, legacy_memo:tx.memo, memo:memo===null?null:hex(memo)}};
    const receipt = receipts.get(String(position));
    entry.outcome = outcome(entry, receipt, cursor);
    if (entry.outcome==='Applied' || entry.outcome==='Partially applied') {
      if (Number.isSafeInteger(receipt.actual_quantity)) entry.quantity = receipt.actual_quantity;
      const annotation = annotations.get(String(position));
      if (decoded.cry && annotation?.version===1 && annotation.position===position &&
          annotation.account===entry.account && annotation.cry===decoded.cry) entry.shout = decoded.cry;
    }
    const previous=rows.get(position);
    if (previous && (entry.account!==previous.account || entry.amount!==previous.amount ||
        Object.keys(entry.transfer).some(k=>entry.transfer[k]!==previous.transfer[k]))) throw Error('Conflicting Index entries');
    rows.set(position, entry);
  }
  return [...rows.values()].sort((a,b)=>a.position>b.position?-1:a.position<b.position?1:0);
}

// Keep only annotations whose receipt is still retained by the live observer.
export function rememberActivity(session, audit) {
  session.annotations ??= new Map();
  for (const event of audit.events) {
    const note = event.launch_annotation ?? event.action_annotation;
    if (note) session.annotations.set(String(note.position), note);
  }
  for (const key of session.annotations.keys()) {
    if (!session.receipts.has(key)) session.annotations.delete(key);
  }
}

// A request memo alone cannot identify a current object. Confirm ownership
// and location in both the verified world and the frame actually displayed.
export function activityTarget(receipt,world,view) {
  if(!world || !view || !['applied','partially_applied'].includes(receipt?.status))return null;
  const {account,cannon,structure}=receipt;
  if(cannon){
    const c=world.cannons.find(c=>c.id===cannon && c.account===account);
    const shown=view.cannons.get(cannon);
    if(c && shown?.account===account && shown.cell===c.cell)return {cell:c.cell,label:'Cannon #'+cannon};
  }
  if(structure?.id){
    const d=world.deflectors?.find(d=>d.id===structure.id);
    const shown=view.deflectors?.get(structure.id);
    if(d && shown?.cell===d.cell && shown.owner===d.owner &&
       world.playability.players.some(p=>p.id===d.owner && p.account===account) &&
       view.playability.players.some(p=>p.id===shown.owner && p.account===account))
      return {cell:d.cell,label:'Diverter #'+d.id};
  }
  return null;
}

export function activityDrawer(doc,visible,account) {
  const get = id => doc.getElementById(id);
  const panel=get('arena-activity'), list=get('activity-list'), message=get('activity-note');
  const refresh=get('activity-refresh');
  let session=null, transactions=null, usable=false, lastRoot=null, pending=false;
  const dock=get('activity-dock'),pin=get('activity-pin');
  const room=doc.defaultView.matchMedia('(min-width: 1024px) and (min-height: 600px)');
  const cursor=()=>session.sequence.last.publication.head.source_to_exclusive;
  const shown=()=>panel.open && !doc.hidden && panel.getClientRects().length>0;
  let readCursor=null;
  function undock(){
    if(dock.hidden)return;
    const focused=dock.contains(doc.activeElement);
    get('standings').after(panel);
    dock.hidden=true;
    pin.textContent='Keep on board';
    if(focused)get('identify-button').focus();
  }
  room.addEventListener('change',()=>{if(!room.matches)undock();});
  get('identify-button').addEventListener('click',undock,true);
  pin.onclick=()=>{
    if(!dock.hidden){undock();return;}
    if(!room.matches || !get('workspace').hidden)return;
    get('reader-close').click();
    dock.hidden=false;
    dock.append(panel);
    pin.textContent='Remove from board';
    panel.querySelector('summary').focus();
  };
  function render() {
    const focus=list.contains(doc.activeElement)?doc.activeElement.dataset.position:null;
    const restoreFocus=()=>{
      if(!focus)return;
      const replacement=list.querySelector('button[data-position="'+focus+'"]');
      (replacement??panel.querySelector('summary')).focus({preventScroll:true});
    };
    const showStatus=text=>{
      message.textContent=text;
      restoreFocus();
    };
    list.replaceChildren();
    refresh.disabled = !usable || pending;
    if (!usable) return showStatus('Waiting for fresh verification.');
    if (pending && !transactions) return showStatus('Reading the game account…');
    if (!transactions) return showStatus('History unavailable. Refresh to retry.');
    let rows;
    try {
      rows=activityRows(transactions,session.source.recipient,{
        receipts:session.receipts,annotations:session.annotations,
        cursor:session.sequence.last.publication.head.source_to_exclusive,
      });
    } catch {
      return showStatus('History could not be reconciled. Outcomes withheld.');
    }
    const world=session.referenceWorld;
    message.textContent=(rows.length?'Newest first. ':'No game requests found. ')+
      'Checked '+transactions.length+' Index record'+(transactions.length===1?'':'s')+'. Older outcomes may be unavailable.';
    for (const row of rows) {
      const li=doc.createElement('li');
      const add=(tag,value)=>{const el=doc.createElement(tag);el.textContent=value;li.append(el);return el;};
      const date=new Date(Number(row.time/1000000n)).toISOString();
      const player=world?.playability?.players.find(p=>p.account===row.account);
      const label=player?'Player #'+player.id:'Account';
      li.style.setProperty('--player',accountColor(row.account));
      add('b',label+(row.account===account()?' · You':''));
      if(row.shout)add('blockquote',row.shout);
      const who=add('strong','');
      const address=doc.createElement('em');
      address.textContent=row.account.slice(0,6)+'…'+row.account.slice(-6)+' · ';
      who.append(address,row.action);
      who.title=row.account;
      add('span',row.outcome+(row.quantity===undefined?'':' · '+row.quantity+' launched'));
      add('small',date.slice(0,10)+' · '+date.slice(11,19)+' UTC · Block '+row.position);
      const receipt=session.receipts.get(String(row.position));
      const target=['Applied','Partially applied'].includes(row.outcome) &&
        activityTarget(receipt,world,visible());
      if(target && get('workspace').hidden){
        const go=add('button','Find '+target.label);
        go.type='button';
        go.dataset.position=String(row.position);
        go.onclick=()=>{
          if(!usable || !go.isConnected || !get('workspace').hidden)return;
          const current=activityTarget(receipt,session.referenceWorld,visible());
          if(!current){render();return;}
          get('reader-close').click();
          doc.dispatchEvent(new CustomEvent('b2z-view-cell',{detail:current}));
          get('board').focus({preventScroll:true});
        };
      }
      list.append(li);
    }
    restoreFocus();
  }
  async function read() {
    const owner=session;
    if (!owner || !usable || pending || !panel.open) return;
    readCursor=cursor();
    pending=true;render();
    try {
      const result=await owner.readActivity(owner.source);
      if (session===owner) transactions=result;
    } catch {
      if (session===owner) transactions=null;
    } finally {
      if (session===owner) {
        pending=false;render();
        if(usable && shown() && cursor()>readCursor)void read();
      }
    }
  }
  panel.addEventListener('toggle',()=>{if(panel.open)void read();});
  refresh.addEventListener('click',read);
  return (next, fresh)=>{
    if (!next?.readActivity || !next.source || !next.sequence.last) next=null;
    if (next!==session) {
      undock();readCursor=null;session=next;transactions=null;pending=false;lastRoot=null;
      panel.open=false;panel.hidden=!session;list.replaceChildren();
    }
    if (!session) return;
    const current=fresh && session.pendingAuthorityHead===undefined && session.statusFailureKind!=='verification';
    if(current && !pending && (readCursor===null || cursor()>readCursor) && shown()){
      lastRoot=session.root;usable=true;void read();return;
    }
    if (lastRoot===session.root && usable===current) return;
    lastRoot=session.root;usable=current;
    // A closed details element retains its children. Clear stale outcomes
    // now, before reopening can expose them without an eligible Index read.
    if (panel.open || !usable) render();
  };
}
