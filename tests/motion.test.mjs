import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartCoordinates, interpolateCoordinates} from '../frontend/motion.js';
test('不同图区间可连续变形，起点、终点及中途接续保持一致', () => {
  const week = chartCoordinates([10, 12, 11, 14, 15, 13, 16]);
  const quarter = chartCoordinates(Array.from({length:90}, (_,i) => 200 + Math.sin(i) * 20));
  assert.equal(week.length, quarter.length);
  assert.deepEqual(interpolateCoordinates(week,quarter,0),week);
  const end = interpolateCoordinates(week,quarter,1);
  end.forEach((p,i) => assert.ok(Math.abs(p[1] - quarter[i][1]) < 1e-9));
  const middle = interpolateCoordinates(week,quarter,.5);
  assert.deepEqual(interpolateCoordinates(middle,week,0),middle);
  assert.ok(chartCoordinates([5,5,5]).flat().every(Number.isFinite));
});
