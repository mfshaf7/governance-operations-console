import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryPackageInspectionTree,deliveryHistoryDesignTree} from '../../src/domain-workspaces/delivery/live-runtime/delivery-history-tree.ts';

const node=(id,type,children=[])=>({id,type,subject:`Retained ${id}`,description:`Original current owner narrative ${id}`,record_ref:`openproject://work_packages/${id}`,status:'done',children});
test('native Work Design receives real design branches without inventing or relabelling execution-only records',()=>{
 const result=deliveryHistoryDesignTree(projection(),'delivery-71');
 assert.equal(result.kind,'Epic');assert.equal(result.children.length,1);
 assert.equal(result.children[0].kind,'Feature');assert.equal(result.children[0].children[0].draftBody,'Original current owner narrative 73');
 assert.equal(deliveryHistoryDesignTree(null,'delivery-71'),null);
 assert.throws(()=>deliveryHistoryDesignTree(projection(),'delivery-99'), /different Delivery package/);
});
function projection(){return {delivery_id:'delivery-71',record_ref:'openproject://work_packages/71',package:{execution_tree:node(71,'Epic',[node(72,'Feature',[node(73,'User story')]),node(74,'PI Objective')])}};}
test('selected retained owner tree preserves complete hierarchy, narratives and actual counts without inventing missing data',()=>{
 const tree=deliveryPackageInspectionTree(projection(),'delivery-71');
 assert.equal(tree.totalChildCount,3);assert.equal(tree.children[0].totalChildCount,1);
 assert.equal(tree.children[0].children[0].description,'Original current owner narrative 73');
 assert.equal(tree.children[0].children[0].workItemId,73);
 assert.equal(tree.children[0].children[0].status,'done');
 assert.equal(tree.children[1].componentType,'PI Objective');
 assert.equal(deliveryPackageInspectionTree(null,'delivery-71'),null);
 const partial=projection();delete partial.package.execution_tree.description;
 assert.equal(deliveryPackageInspectionTree(partial,'delivery-71').description,'Description unavailable.');
});
test('foreign package, root, node binding, duplicate and excessive depth fail closed',()=>{
 const wrongPackage = /different Delivery package/;
 const wrongHierarchy = /inconsistent or excessive hierarchy/;
 const changes = [
  [v => v.delivery_id = "delivery-99", wrongPackage],
  [v => v.record_ref = "openproject://work_packages/99", wrongPackage],
  [v => v.package.execution_tree.id = 99, wrongPackage],
  [v => v.package.execution_tree.children[0].record_ref = "openproject://work_packages/99", wrongHierarchy],
  [v => v.package.execution_tree.children.push(v.package.execution_tree.children[0]), wrongHierarchy],
  [v => {
   let parent = v.package.execution_tree;
   for (let i = 0; i < 34; i++) {
    parent.children = [node(100 + i, "Task")];
    parent = parent.children[0];
   }
  }, wrongHierarchy],
 ];
 for (const [change, reason] of changes) {
  const value = projection();
  change(value);
  assert.throws(() => deliveryPackageInspectionTree(value, "delivery-71"), reason);
 }
});

test('the 8,192 item limit includes the root even for a shallow tree',()=>{
 const value=projection();
 const children=Array.from({length:8191},(_,i)=>node(100+i,'Task'));
 value.package.execution_tree.children=children;
 assert.equal(deliveryPackageInspectionTree(value,'delivery-71').totalChildCount,8191);
 children.push(node(8291,'Task'));
 assert.throws(()=>deliveryPackageInspectionTree(value,'delivery-71'),/excessive hierarchy/);
});
