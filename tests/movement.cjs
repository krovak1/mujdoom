'use strict';
const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync('src/p2_world.js','utf8');
const colliders = [], BOUND = 100, H = () => 0;
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const {movePlayerBody,ceilingAt} = eval(src.slice(src.indexOf('function collide('),src.indexOf('function pointInSolid('))+';({movePlayerBody,ceilingAt})');
function wall(x,z,hw,hd,top=5,kind='wall') {
  const box = {t:'b',x,z,hw,hd,top,kind};
  colliders.push(box);
  return box;
}
function walk(x,z,vx,vz,fps,crouch=false) {
  const body = {pos:{x,y:0,z},vel:{x:vx,y:0,z:vz},onGround:true,crouch};
  for(let i=0;i<fps;i++) {
    body.vel.y=-22/fps;
    const {g}=movePlayerBody(body,1/fps);
    body.pos.y=Math.max(g,body.pos.y);
  }
  return body.pos;
}
for (const fps of [20,30,60,144]) {
  colliders.length=0;
  for (const sign of [-1,1]) wall(sign*0.85,0,0.5,2);
  assert(walk(0,-3,0,6,fps).z>2.99);
  assert(walk(0,3,0,-6,fps).z< -2.99);
  colliders.length=0;
  wall(0,0,.03,8);
  const slide=walk(-1,0,30,6,fps);
  assert(slide.x<=-.34999 && slide.z>5.99);
  wall(0,2,4,.1);
  const corner=walk(-1,0,8,8,fps);
  assert(corner.x<=-.34999 && corner.z<=1.58001);
  assert(walk(corner.x,corner.z,-3,-3,fps).x< -3);
  colliders.length=0;
  for (let i=0;i<10;i++) wall(0,i*.6,.8,.3,(i+1)*.48,'stairs');
  assert(Math.abs(walk(0,-1,0,6,fps).y-4.8)<1e-5);
  colliders.length=0;
  wall(0,0,3,2,1.6,'platform').bottom=1.3;
  assert(walk(0,-3,0,6,fps).z< -2);
  assert(walk(0,-3,0,6,fps,true).z>2.99);
  const jump={pos:{x:0,y:0,z:0},vel:{x:0,y:7,z:0},onGround:false,crouch:true};
  movePlayerBody(jump,.05);
  assert(jump.pos.y+1.18<=ceilingAt(jump.pos)+1e-6 && jump.vel.y===0);
}
console.log('Movement OK at 20, 30, 60 and 144 FPS');
