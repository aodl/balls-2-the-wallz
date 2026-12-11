import {contextSites} from '../../../apps/b2z-observer/context-sites.mjs';
import {ownedReservoirs} from '../../../apps/b2z-observer/owned-reservoirs.mjs';

// Only navigate to a structure still owned at the independently verified head.
// A successful historical receipt need not describe the current board.
export function presentationTarget(snapshot, account, receipt) {
  if (!receipt || receipt.account !== account || receipt.reason !== 'ACCEPTED' ||
      !['applied', 'partially_applied'].includes(receipt.status)) return null;
  const {world, configuration} = snapshot;
  if (['purchase_completed', 'cannon_moved'].includes(receipt.kind)) {
    const c = world.cannons.find(c => c.id === receipt.cannon && c.account === account);
    if (!c || (receipt.kind === 'cannon_moved' && c.cell !== receipt.after)) return null;
    return {kind:'cannons', entry:c.id, cell:c.cell};
  }
  const sites = contextSites(world, configuration);
  const owner = sites.owner(account);
  if (owner === undefined) return null;
  if (['deflector_built', 'deflector_moved', 'deflector_reoriented'].includes(receipt.kind)) {
    const expected = receipt.structure;
    const d = world.deflectors.find(d => d.id === expected?.id && d.owner === owner);
    if (!d || d.cell !== expected.cell || d.orientation !== expected.orientation) return null;
    return {kind:'diverters', entry:d.id, cell:d.cell, orientation:d.orientation};
  }
  if (receipt.kind === 'reservoir_built' && sites.owns(account, receipt.cell)) {
    const groups = ownedReservoirs(world, tile => sites.owns(account, tile), {});
    const group = groups.find(g => g.tiles.includes(receipt.cell));
    if (group) return {kind:'reservoirs', entry:group.near, cell:receipt.cell,
                       owned:group.owned, total:group.tiles.length};
  }
  return null;
}
