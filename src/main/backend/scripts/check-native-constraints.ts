import assert from 'node:assert/strict';
import {QACriticAgent} from '../src/services/agents/QACriticAgent';
const source='Gói dịch vụ áp dụng cho doanh nghiệp dưới 50 nhân sự và doanh thu dưới 10 tỷ đồng/năm.';
const claim='Gói dịch vụ áp dụng cho doanh nghiệp dưới 50 nhân sự.';
const review=await QACriticAgent({format:'post',sources:[{id:1,kind:'text',label:'Điều kiện dịch vụ',extracted:source}]},{caption:claim},{scenes:[{line:claim,screenText:[claim]}]});
assert.equal(review.pass,false,'a correct headcount number must not hide the coupled revenue condition');
assert.ok(review.issues.some(i=>/doanh thu|10\s*tỷ/iu.test(i.reason)),JSON.stringify(review));
console.log('PASS actual Antigravity source review rejects a copied correct number when the candidate drops its coupled revenue condition.');
