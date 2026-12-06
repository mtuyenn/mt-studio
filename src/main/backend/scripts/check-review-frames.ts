import assert from 'node:assert/strict';
import {citedReviewFrames} from '../src/services/reviewFrames';
import {editReviewFrames} from '../src/services/reviewEvidence';
import type {TimelineState} from '../../../shared/types';
assert.deepEqual(citedReviewFrames('Cảnh 5: tại khung 1414 (47.13s), khung hình 1406–1458'),[1414,1406,1432,1458]);
assert.deepEqual(citedReviewFrames('khung mẫu 1805, 1808, 1811 và frame #1876'),[1805,1808,1811,1876]);
assert.deepEqual(citedReviewFrames('frames: 10-20; khung 30 đến 40'),[10,15,20,30,35,40]);
assert.deepEqual(citedReviewFrames('Cảnh 5, ảnh photo-17, 60.17s, g=3 và h=3'),[]);
const reference={fps:30,tracks:{visual:[{scene:'one',start:100,duration:100}]}} as unknown as TimelineState;
const moved={fps:30,tracks:{visual:[{scene:'one',start:200,duration:100}]}} as unknown as TimelineState;
assert.deepEqual(editReviewFrames('Sửa khung 141 và frame 150',reference,moved),[241,250],'explicit frame requests follow the same scene after earlier cuts move it');
console.log('PASS Vietnamese/English decoded frame citations, lists and interval interior; scene IDs, photo IDs and timestamps are excluded.');

assert.deepEqual(citedReviewFrames("các khung tham chiếu 1805, 1854, 1876 và 1947"),[1805,1854,1876,1947]);
assert.deepEqual(citedReviewFrames("frames 10, 12 and 15"),[10,12,15]);
