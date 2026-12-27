// Run with node --test sunset.test.mjs (Node 22+).
import test from 'node:test';
import assert from 'node:assert/strict';
import {startHour, sunset, sunPosition, sunsetWalk} from './sunset.js';
import {Vector3} from './vendor/three.module.min.js';

const near=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-8,`${value} vs ${expected}`);

test('three hours at 18x, ending at the horizon after ten minutes',()=>{
  const t=sunsetWalk();
  t.sample(512);
  let previous=1;
  for(let ms=0;ms<=600000;ms+=500){
    t.sample(512+ms);
    near(t.hour,startHour+ms/200000);
    const d=sunPosition(t.hour,new Vector3());
    near(d.length(),1);
    assert.ok(d.x<0 && d.y<previous && d.y>=-1e-7);
    previous=d.y;
    assert.equal(t.playing,ms<600000);
  }
  near(previous,0);
  t.sample(1000512);
  near(t.hour,sunset);
  assert.equal(t.remaining,0);
  t.toggle();
  assert.equal(t.playing,true);
  near(t.hour,startHour);
  assert.equal(t.remaining,600000);
});

test('paused and background time do not count against the walk',()=>{
  const t=sunsetWalk();
  t.sample(0); t.sample(95000);
  t.toggle(); t.sample(200000);
  assert.equal(t.remaining,505000);
  t.toggle(); t.sample(200100); t.sample(305100);
  t.suspend(); t.sample(900000); t.sample(1000000);
  near(t.hour,startHour+1.5);
  assert.equal(t.remaining,300000);
  t.sample(1300000);
  near(t.hour,sunset);
  assert.equal(t.playing,false);
});

test('first headset entry restarts autoplay and respects deliberate choices',()=>{
  const t=sunsetWalk();
  t.sample(0); t.sample(82000);
  t.enterVR(); t.sample(100000);
  assert.equal(t.remaining,600000);
  t.sample(200000); t.enterVR();
  assert.equal(t.remaining,500000);
  const manual=sunsetWalk();
  manual.seek(18); manual.enterVR();
  assert.equal(manual.playing,false);
  manual.toggle(); manual.sample(0); manual.sample(100000);
  near(manual.hour,18.5);
  manual.seek(10); manual.toggle(); near(manual.hour,startHour);
  const day=sunsetWalk(false);
  day.enterVR(); day.sample(200000);
  assert.equal(day.hour,14.5);
  assert.equal(day.playing,false);
});

test('seeking to the rounded range maximum replays on the first press',()=>{
  const t=sunsetWalk();
  for (const max of [Number(sunset.toPrecision(15)), Math.fround(sunset)]) {
    t.seek(max);
    assert.equal(t.hour,sunset);
    assert.equal(t.remaining,0);
    t.toggle();
    assert.equal(t.playing,true);
    assert.equal(t.remaining,600000);
  }
});
