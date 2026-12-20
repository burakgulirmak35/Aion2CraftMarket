const assert=require('node:assert/strict');
const {resale}=require('../renderer/cost');
for(const pair of [[100,125],[200,100],[0,100],[null,100],[100,null],[100,NaN]])assert.equal(resale(...pair),null);
assert.deepEqual(resale(100,150),{local:100,world:150,tax:30,net:120,profit:20,percent:20});
console.log('Resale tests passed');
