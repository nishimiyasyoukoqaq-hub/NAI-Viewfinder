// Frustum v11.0 pose catalogue, quick poses and local joint conventions.
// Adapted from 3D机位.html © 2026 Luxvanyu, MIT. See the distributed license.
import {Euler, Quaternion, Vector3} from 'three';
import {clamp, limitFor, rad, round, wrap} from './rig.js';

// Base angles: trunk pitch, left/right [thigh, spread, knee], left/right
// [upper arm, spread, elbow], pelvis drop. Source angles are all degrees.
const quick = {
  stand: [0,0,3,0,0,3,0,4,6,-12,4,6,-12,0],
  walk: [6,-24,3,10,22,3,24,24,6,-18,-22,6,-18,-0.05],
  run: [18,-44,5,36,38,5,62,50,8,-68,-48,8,-74,-0.14],
  sit: [4,-88,4,88,-88,4,88,-4,8,-74,-4,8,-74,-0.42],
  wave: [-4,0,4,0,0,4,0,4,8,-14,-145,22,-28,0],
  ledge: [-10,-88,6,82,-82,8,104,26,18,-4,26,18,-4,-0.32],
  lean: [38,-12,6,14,10,6,12,-26,12,-22,-26,12,-22,0.01],
  jump: [14,-76,12,88,38,8,42,-128,24,-32,52,20,-28,0.22],
  hero_land: [28,-92,16,95,32,10,95,-55,12,-12,48,30,-28,-0.45],
  tiptoe: [0,0,3,0,0,3,0,4,6,-12,4,6,-12,0.07],
};

// id, name, family, source caption, hip drop, joint offsets, prompt, grip.
const library = [
  ['lib_stand', '自然站立', '站姿日常', '基础 / 正面', 0,
    {},
    'standing'],
  ['lib_hips', '叉腰自信站', '站姿日常', '气场 / 立绘', 0,
    {torsoPitch:-4, lArmPitch:12, lArmSpread:44, lElbow:-88, lElbowSwing:-36, rArmPitch:12, rArmSpread:44, rElbow:-88, rElbowSwing:-36, lLegSpread:10, rLegSpread:10},
    'standing, hands on own hips, legs apart'],
  ['lib_cross', '双臂抱胸', '站姿日常', '冷酷 / 角色设定', 0,
    {torsoPitch:-3, headYaw:-12, lArmPitch:-36, lArmSpread:4, lArmTwist:26, lElbow:-96, lElbowSwing:-18, rArmPitch:-40, rArmSpread:4, rArmTwist:-26, rElbow:-100, rElbowSwing:-18, lLegSpread:8, rLegSpread:6},
    'standing, crossed arms'],
  ['lib_lookback', '回眸张望', '站姿日常', '背面 / 叙事感', 0,
    {torsoYaw:34, headYaw:52, headPitch:-6, lArmPitch:14, lArmSpread:12, lElbow:-24, rArmPitch:-18, rArmSpread:14, rElbow:-38, lLegPitch:-10, rLegPitch:12},
    'looking back, twisted torso'],
  ['lib_casual', '重心斜倚站', '站姿日常', '日常 / 街拍', -0.04,
    {torsoRoll:10, headRoll:-8, headYaw:14, lArmPitch:8, lArmSpread:16, lElbow:-42, rArmPitch:-12, rArmSpread:8, rElbow:-28, lLegPitch:-8, lLegSpread:14, lKnee:16, rLegSpread:4},
    'standing, contrapposto, head tilt'],
  ['lib_wave', '挥手打招呼', '站姿日常', '活泼 / 互动', 0,
    {torsoRoll:-6, headRoll:8, lArmPitch:8, lArmSpread:12, lElbow:-18, rArmPitch:-148, rArmSpread:28, rElbow:-32, lLegSpread:8, rLegSpread:10},
    'waving, arm up', 'open'],
  ['lib_behind', '背手乖巧站', '站姿日常', '校园 / 乖巧', 0,
    {torsoPitch:8, headPitch:-6, lArmPitch:28, lArmSpread:10, lElbow:-52, lElbowSwing:-22, rArmPitch:28, rArmSpread:10, rElbow:-52, rElbowSwing:-22, lLegSpread:4, rLegSpread:4},
    'standing, arms behind back, leaning forward'],
  ['lib_scurve', 'S形重心立绘', '站姿日常', '时尚 / 优雅', -0.02,
    {pelvisPitch:6, pelvisRoll:8, torsoPitch:-8, torsoRoll:-14, torsoYaw:16, headYaw:-18, headRoll:10, lArmPitch:-24, lArmSpread:22, lElbow:-64, rArmPitch:18, rArmSpread:28, rElbow:-26, lLegPitch:-14, lLegSpread:8, lKnee:18, rLegPitch:10, rLegSpread:12},
    'standing, contrapposto, twisted torso'],
  ['lib_sit', '标准端坐', '坐姿靠卧', '椅子 / 教室', -0.42,
    {torsoPitch:4, headPitch:2, lArmPitch:-8, lArmSpread:4, lElbow:-62, lElbowSwing:-14, rArmPitch:-8, rArmSpread:4, rElbow:-62, rElbowSwing:-14, lLegPitch:-88, lLegSpread:4, lKnee:88, rLegPitch:-88, rLegSpread:4, rKnee:88},
    'sitting, hands on own thighs'],
  ['lib_ledge', '坐高台垂腿', '坐姿靠卧', '天台 / 塔尖', -0.32,
    {torsoPitch:-10, headPitch:12, lArmPitch:22, lArmSpread:14, lElbow:8, rArmPitch:22, rArmSpread:14, rElbow:8, lLegPitch:-88, lLegSpread:6, lKnee:82, rLegPitch:-82, rLegSpread:8, rKnee:104},
    'sitting, dangling legs, leaning back'],
  ['lib_hugknee', '抱膝蜷坐', '坐姿靠卧', '情绪 / 孤独', -0.69,
    {torsoPitch:24, headPitch:14, lArmPitch:-46, lArmSpread:18, lElbow:-62, lElbowSwing:-18, rArmPitch:-46, rArmSpread:18, rElbow:-62, rElbowSwing:-18, lLegPitch:-120, lLegSpread:8, lKnee:128, rLegPitch:-120, rLegSpread:8, rKnee:128},
    'sitting, hugging own legs, knees up'],
  ['lib_lotus', '盘腿打坐', '坐姿靠卧', '室内 / 放松', -0.84,
    {torsoPitch:4, headPitch:0, lArmPitch:-10, lArmSpread:16, lElbow:-44, lElbowSwing:-14, rArmPitch:-10, rArmSpread:16, rElbow:-44, rElbowSwing:-14, lLegPitch:-86, lLegSpread:34, lLegTwist:-58, lKnee:118, rLegPitch:-86, rLegSpread:34, rLegTwist:58, rKnee:118},
    'sitting, indian style'],
  ['lib_crossleg', '跷二郎腿', '坐姿靠卧', '咖啡厅 / 优雅', -0.42,
    {torsoPitch:-6, torsoYaw:8, headYaw:-8, lArmPitch:-8, lArmSpread:6, lElbow:-62, lElbowSwing:-16, rArmPitch:-12, rArmSpread:6, rElbow:-68, rElbowSwing:-22, lLegPitch:-88, lLegSpread:4, lKnee:88, rLegPitch:-106, rLegSpread:2, rLegTwist:-18, rKnee:108},
    'sitting, crossed legs'],
  ['lib_seiza', '正坐 / 跪坐', '坐姿靠卧', '和风 / 室内', -0.65,
    {torsoPitch:6, headPitch:2, lArmPitch:-10, lArmSpread:6, lElbow:-54, lElbowSwing:-16, rArmPitch:-10, rArmSpread:6, rElbow:-54, rElbowSwing:-16, lLegPitch:-86, lLegSpread:4, lKnee:148, lAnklePitch:85, rLegPitch:-86, rLegSpread:4, rKnee:148, rAnklePitch:85},
    'seiza, hands on own thighs'],
  ['lib_sidefloor', '侧撑地斜坐', '坐姿靠卧', '地面 / 休闲', -0.84,
    {torsoPitch:-10, torsoRoll:-16, headRoll:12, headPitch:4, lArmPitch:18, lArmSpread:26, lElbow:-6, rArmPitch:-12, rArmSpread:12, rElbow:-50, rElbowSwing:-14, lLegPitch:-86, lLegSpread:26, lLegTwist:-46, lKnee:112, rLegPitch:-84, rLegSpread:32, rLegTwist:44, rKnee:108},
    'sitting, on ground, arm support'],
  ['lib_walk', '自然行走', '动感战斗', '街景 / 动态', -0.05,
    {torsoPitch:6, torsoYaw:-8, lArmPitch:24, lArmSpread:8, lElbow:-18, rArmPitch:-24, rArmSpread:8, rElbow:-26, lLegPitch:-26, lLegSpread:4, lKnee:12, rLegPitch:24, rLegSpread:4, rKnee:24},
    'walking'],
  ['lib_sprint', '疾速奔跑', '动感战斗', '追逐 / 速度感', -0.14,
    {torsoPitch:22, torsoYaw:-16, lArmPitch:56, lArmSpread:12, lElbow:-72, rArmPitch:-58, rArmSpread:12, rElbow:-82, lLegPitch:-56, lLegSpread:6, lKnee:52, rLegPitch:44, rLegSpread:6, rKnee:68},
    'running, leaning forward', 'fist fist'],
  ['lib_leap', '腾空飞跃', '动感战斗', '高空 / 广角', 0.24,
    {torsoPitch:14, torsoRoll:-8, lArmPitch:-135, lArmSpread:32, lElbow:-28, rArmPitch:52, rArmSpread:28, rElbow:-32, lLegPitch:-82, lLegSpread:16, lKnee:98, rLegPitch:42, rLegSpread:12, rKnee:46},
    'jumping, arm up, bent knees', 'open'],
  ['lib_heroland', '单膝英雄落地', '动感战斗', '冲击 / 低机位', -0.45,
    {torsoPitch:32, headPitch:-22, lArmPitch:-64, lArmSpread:14, lElbow:-10, rArmPitch:52, rArmSpread:38, rElbow:-26, lLegPitch:-94, lLegSpread:20, lKnee:96, rLegPitch:34, rLegSpread:14, rKnee:98},
    'landing, on one knee, leaning forward', 'relax open'],
  ['lib_kick', '高踢腿飞踢', '动感战斗', '格斗 / 透视张力', 0.05,
    {torsoPitch:-18, torsoRoll:-16, torsoYaw:28, lArmPitch:-42, lArmSpread:44, lElbow:-58, rArmPitch:36, rArmSpread:38, rElbow:-48, lLegPitch:-118, lLegSpread:28, lKnee:12, rLegPitch:18, rLegSpread:14, rKnee:24},
    'high kick, kicking', 'fist fist'],
  ['lib_sword', '蓄力挥砍', '动感战斗', '武器 / 战斗', -0.14,
    {torsoPitch:16, torsoYaw:-34, headYaw:32, lArmPitch:-86, lArmSpread:-10, lElbow:-42, rArmPitch:-112, rArmSpread:36, rElbow:-48, lLegPitch:-34, lLegSpread:18, lKnee:38, rLegPitch:32, rLegSpread:18, rKnee:22},
    'holding sword, twisted torso', 'fist fist'],
  ['lib_archer', '拉弓瞄准', '动感战斗', '弓箭 / 侧身', -0.05,
    {torsoYaw:54, headYaw:-52, lArmPitch:-88, lArmSpread:4, lElbow:-8, rArmPitch:-78, rArmSpread:68, rElbow:-116, lLegSpread:16, rLegSpread:16},
    'drawing bow, outstretched arm', 'fist fist'],
  ['lib_guard', '格斗防御架势', '动感战斗', '对峙 / 武术', -0.07,
    {torsoPitch:14, torsoYaw:26, headYaw:-22, lArmPitch:-68, lArmSpread:18, lElbow:-96, rArmPitch:-54, rArmSpread:14, rElbow:-108, lLegPitch:-28, lLegSpread:16, lKnee:34, rLegPitch:26, rLegSpread:16, rKnee:32},
    'fighting stance, clenched hands', 'fist fist'],
  ['lib_float', '漂浮失重', '动感战斗', '科幻 / 梦幻', 0.35,
    {torsoPitch:-22, torsoRoll:12, headPitch:-16, lArmPitch:-54, lArmSpread:56, lElbow:-36, rArmPitch:-32, rArmSpread:48, rElbow:-44, lLegPitch:-28, lLegSpread:14, lKnee:56, rLegPitch:14, rLegSpread:10, rKnee:28},
    'floating, arched back, looking up', 'open open'],
  ['lib_lean', '俯身看镜头', '镜头上半身', '近景 / 压迫感', 0.01,
    {torsoPitch:38, headPitch:-28, lArmPitch:-28, lArmSpread:16, lElbow:-24, rArmPitch:-28, rArmSpread:16, rElbow:-24, lLegPitch:-12, lLegSpread:10, lKnee:14, rLegPitch:10, rLegSpread:10, rKnee:12},
    'leaning forward'],
  ['lib_think', '托腮思考', '镜头上半身', '特写 / 肖像', 0,
    {headRoll:12, headPitch:6, lArmPitch:-34, lArmSpread:6, lElbow:-88, lElbowSwing:-32, rArmPitch:-68, rArmSpread:14, rElbow:-124, rElbowSwing:-18},
    'hand on own chin, thinking'],
  ['lib_salute', '遮阳远眺', '镜头上半身', '户外 / 逆光', 0,
    {torsoPitch:-6, headPitch:-12, lArmPitch:10, lArmSpread:18, lElbow:-34, rArmPitch:-116, rArmSpread:32, rElbow:-112, rElbowSwing:-22},
    'shading eyes, looking afar', 'open'],
  ['lib_hold', '双手捧物 / 构图框', '镜头上半身', '道具 / 互动', 0,
    {torsoPitch:8, headPitch:8, lArmPitch:-54, lArmSpread:-6, lElbow:-74, lElbowSwing:-24, rArmPitch:-54, rArmSpread:-6, rElbow:-74, rElbowSwing:-24},
    'cupped hands, looking down'],
  ['lib_stretch', '伸懒腰举双臂', '镜头上半身', '清晨 / 舒展', 0.04,
    {torsoPitch:-14, headPitch:-16, lArmPitch:-158, lArmSpread:26, lElbow:-24, rArmPitch:-158, rArmSpread:26, rElbow:-24, lLegSpread:10, rLegSpread:10},
    'stretching, arms up', 'open open'],
  ['lib_shy', '捂脸 / 害羞', '镜头上半身', '表情 / 情绪', -0.02,
    {torsoPitch:10, headPitch:12, headRoll:-8, lArmPitch:-74, lArmSpread:4, lElbow:-108, lElbowSwing:-16, rArmPitch:-74, rArmSpread:4, rElbow:-108, rElbowSwing:-16, lLegSpread:4, rLegSpread:4},
    'covering face, hands on own face'],
  ['lib_point', '指尖前指镜头', '镜头上半身', '强透视 / 宣言', 0,
    {torsoYaw:-22, headYaw:20, lArmPitch:16, lArmSpread:28, lElbow:-58, rArmPitch:-92, rArmSpread:6, rElbow:-6, lLegSpread:12, rLegSpread:12},
    'pointing, outstretched arm', 'point'],
  ['lib_lookup', '仰望星空', '镜头上半身', '低机位 / 治愈', 0,
    {torsoPitch:-16, headPitch:-34, lArmPitch:-24, lArmSpread:26, lElbow:-28, rArmPitch:-74, rArmSpread:24, rElbow:-18},
    'looking up, reaching up', 'open'],
];

// The original menus expose nine rows. The solver also has a tiptoe base.
const shortcuts = [
  ['stand', '站立', '快捷姿态', '自然站立', 0, {}, 'standing'],
  ['walk', '行走', '快捷姿态', '自然行走', -0.05, {}, 'walking'],
  ['run', '奔跑', '快捷姿态', '疾速奔跑', -0.14, {}, 'running, leaning forward', 'fist fist'],
  ['sit', '坐姿', '快捷姿态', '标准端坐', -0.42, {}, 'sitting, hands on own thighs'],
  ['wave', '举手示意', '快捷姿态', '挥手打招呼', 0, {}, 'waving, arm up', 'open'],
  ['ledge', '坐高台垂腿', '快捷姿态', '坐高台垂腿', -0.32, {}, 'sitting, dangling legs, leaning back'],
  ['lean', '俯身看镜头', '快捷姿态', '俯身看镜头', 0.01, {}, 'leaning forward'],
  ['jump', '腾空飞跃', '快捷姿态', '腾空飞跃', 0.22, {}, 'jumping, arm up, bent knees', 'open'],
  ['hero_land', '单膝落地', '快捷姿态', '单膝英雄落地', -0.45, {}, 'landing, on one knee, leaning forward', 'relax open'],
  ['tiptoe', '踮脚站立', '快捷姿态', '踮脚', 0.07, {}, 'standing, tiptoes'],
];

const all = [...library, ...shortcuts];
const byKey = new Map(all.map(row => [row[0], row]));
const byName = new Map(library.map(row => [row[1], row]));
const rom = {
  pelvisPitch:[-35,45], pelvisRoll:[-30,30],
  torsoPitch:[-40,65], torsoRoll:[-35,35], torsoYaw:[-65,65],
  headPitch:[-55,50], headYaw:[-75,75], headRoll:[-40,40],
  armPitch:[-175,65], armSpread:[-35,165], armTwist:[-95,95],
  elbow:[-150,0], elbowSwing:[-45,25],
  wristPitch:[-80,80], wristYaw:[-90,90], wristRoll:[-45,45],
  legPitch:[-135,48], legSpread:[-25,85], legTwist:[-70,70],
  knee:[0,155], kneeSwing:[-15,15], anklePitch:[-45,90], ankleRoll:[-35,35], toePitch:[-65,65]
};

function unpack(input) {
  const obj = typeof input === 'string' ? {pose:input} : (input || {});
  const raw = String(obj.pose ?? obj.mossId ?? obj.id ?? '').trim().replace(/^moss_/i,'');
  const key = raw.toLowerCase();
  let row = byKey.get(key) || byName.get(raw) || byKey.get('lib_' + key);
  // In saved scenes a library selection is stored as stand + poseLabel
  // + a full joints object. Do not add the library offsets a second time.
  if (obj.pose === 'stand' && byName.has(obj.poseLabel)) row = byName.get(obj.poseLabel);
  const id = row?.[0] || 'stand';
  const base = Object.hasOwn(quick,id) ? quick[id] : quick.stand;
  const src = obj.joints ?? obj.j ?? obj;
  const j = {...(row?.[5] || {}), ...src};
  return {obj,j,base,id,row};
}

const num = v => Number.isFinite(v) ? v : 0;
const q = (x=0,y=0,z=0) => new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,'YXZ'));
function angles(name, rot) {
  const e = new Euler().setFromQuaternion(rot,'XYZ');
  const a = [e.x,e.y,e.z].map(v => v/rad);
  const b = [a[0]+180,180-a[1],a[2]+180].map(wrap);
  const cost = v => v.reduce((sum,n,i) => {
    const [lo,hi] = limitFor(name,i);
    return sum + 1000 * (n-clamp(n,lo,hi))**2 + n*n;
  },0);
  return (cost(a) <= cost(b) ? a : b).map((n,i) => round(clamp(n,...limitFor(name,i)),3) || 0);
}

// Frustum places the elbow and knee hinges a few mm off the long axes.
// Rotate the local basis so our straight -Y segments reach in the same
// direction, undoing each basis change at the following joint.
const armA = -Math.atan2(.016,.340)/rad, armB = Math.atan2(.016,.310)/rad;
const legA = Math.atan2(.022,.450)/rad, legB = -Math.atan2(.022,.440)/rad;
const footPitch = {flat:0, relaxed:2, tiptoe:-42, curl:8, splay:-6, point:18, big_toe_up:0, barefoot_grip:10};

// Only arm pitch, arm spread, elbow flexion and leg spread are changed by
// Frustum's collision pass. The bridge captures that non-persistent result on
// snapshot. For the original unedited library rows the only change was cross.
function resolvedJoints(obj,j,base) {
  if (obj.autoResolveSelfCollision === false) return null;
  if (obj._vfRig && typeof obj._vfRig === 'object') return obj._vfRig;
  const cross = byKey.get('lib_cross')[5];
  if (base===quick.stand && Object.entries(cross).every(([key,v]) => j[key]===v))
    return {lASpr:15.3125,rASpr:16.375};
  return null;
}

const xyz = v => new Quaternion().setFromEuler(new Euler(v[0]*rad,v[1]*rad,v[2]*rad,'XYZ'));
// Some wrist rotations cross the XYZ singularity after the palm-axis change.
// Share axial twist with the forearm to stay in range while keeping the wrist
// centre, fingertip direction and palm normal fixed.
function writeForearm(out,side,elbow,wrist) {
  const e = side+'Elbow', w = side+'Wrist';
  const target = elbow.clone().multiply(wrist);
  const down = new Vector3(0,-1,0).applyQuaternion(elbow);
  let best = Infinity;
  for (let step=0;step<=44;step++) {
    const t = (step%2 ? 1 : -1)*Math.ceil(step/2)*5;
    const ev = angles(e,elbow.clone().multiply(q(0,t)));
    const wv = angles(w,q(0,-t).multiply(wrist));
    const actual = xyz(ev);
    const error = new Vector3(0,-1,0).applyQuaternion(actual).angleTo(down)
      + actual.multiply(xyz(wv)).angleTo(target);
    if (error < best) { out[e]=ev; out[w]=wv; best=error; }
    if (best < .004*rad) return;
  }
}

function convert({obj,j,base,id}) {
  const resolved = resolvedJoints(obj,j,base);
  const out = {};
  const angle = (name,value) => obj.clampROM === false || !Object.hasOwn(rom,name)
    ? num(value) : clamp(num(value),...rom[name]);
  const put = (key,rotation) => { out[key] = angles(key,rotation); };
  const axis = name => angle(name,j[name]);

  // World yaw belongs to actor.yaw. Preserve inclination and local pelvis roll.
  const pelvis = q(num(obj.rotX),0,num(obj.rotZ)).multiply(q(axis('pelvisPitch'),0,axis('pelvisRoll')));
  put('pelvis',pelvis);
  const tx = angle('torsoPitch',base[0]+num(j.torsoPitch)), ty = axis('torsoYaw'), tz = axis('torsoRoll');
  const spine = (weight,bias) => q(tx*weight+bias,ty*weight,tz*weight);
  put('torso',spine(.35,-4).multiply(spine(.35,6)).multiply(spine(.30,-2)));
  const hx = angle('headPitch',num(j.headPitch)+(id==='lean' ? -28 : 0));
  const hy = axis('headYaw'), hz = axis('headRoll');
  put('neck',q(.3*hx,.3*hy,.3*hz));
  put('head',q(.7*hx,.7*hy,.7*hz));

  // The old model calls the -X side l. Viewfinder labels the figure's own
  // left (+X). Keep the world geometry and swap the *names*, not the axes.
  for (const [src,dest,s,leg,arm] of [['l','r',-1,1,7],['r','l',1,4,10]]) {
    const value = (prop,alias,legacy) => num(j[src+prop] ?? (alias && j[src+alias]) ?? (legacy && j[src+legacy]));
    const a = (prop,offset=0,alias,legacy) => angle(prop[0].toLowerCase()+prop.slice(1),offset+value(prop,alias,legacy));
    const solved = (suffix,fallback) => Number.isFinite(resolved?.[src+suffix]) ? resolved[src+suffix] : fallback;
    const clavicle = q(0,-s*value('ClavicleYaw'),s*value('ClaviclePitch'));
    const upper = q(solved('AX',a('ArmPitch',base[arm],'Arm')),a('ArmTwist'),
      s*solved('ASpr',a('ArmSpread',base[arm+1],'ArmOut')));
    put(dest+'Shoulder',clavicle.multiply(upper).multiply(q(armA)));
    const elbow = q(-armA).multiply(q(solved('E',a('Elbow',base[arm+2])),0,s*a('ElbowSwing'))).multiply(q(armB));
    // Source palms face +Z. In our neutral rig palms face the torso.
    const wrist = q(-armB).multiply(q(a('WristPitch'),s*a('WristYaw'),s*a('WristRoll'))).multiply(q(0,s*90));
    writeForearm(out,dest,elbow,wrist);
    const thigh = q(a('LegPitch',base[leg],'HipPitch','Leg'),a('LegTwist'),
      s*solved('LSpr',a('LegSpread',base[leg+1],'HipOut')));
    const calf = q(a('Knee',base[leg+2]),0,s*a('KneeSwing'));
    put(dest+'Hip',thigh.clone().multiply(q(legA)));
    put(dest+'Knee',q(-legA).multiply(calf).multiply(q(legB)));
    const foot = j[src+'FootPose'] || obj[src+'FootPose'] || 'flat';
    const tiptoe = id === 'tiptoe' || foot === 'tiptoe';
    let pitch = clamp(a('AnklePitch') || (tiptoe ? 42 : 0),-55,88);
    let roll = s*a('AnkleRoll');
    const basePitch = tiptoe ? -42 : typeof foot === 'object' ? num(foot.basePitch)
      : Object.hasOwn(footPitch,foot) ? footPitch[foot] : 0;
    let toes = basePitch+a('ToePitch');
    // A saved ground snap carries a contact mask in the *source* convention.
    // The local expression of world up is the second row of the foot matrix.
    if (obj._groundedFeet?.[src+'Leg'] && id!=='jump' && !(obj.hipDropOverride>.12)) {
      const shin = pelvis.clone().multiply(thigh).multiply(calf);
      const up = () => new Vector3(0,1,0).applyQuaternion(shin.clone().multiply(q(pitch)).invert());
      let u = up();
      const error = Math.atan2(u.z,u.y)/rad;
      if (!tiptoe && u.y>.35 && Math.abs(error)<=4) {
        pitch = clamp(pitch+error,-55,88);
        u = up();
      }
      if (Math.abs(roll)<.0001 && u.y>.35) roll = clamp(Math.atan2(-u.x,u.y)/rad,-35,35);
      u.applyQuaternion(q(0,0,-roll));
      if (Math.abs(a('ToePitch'))<.0001 && u.y>.25 && u.z<-.015)
        toes = clamp(Math.atan2(u.z,u.y)/rad,-65,0);
    }
    put(dest+'Ankle',q(-legB).multiply(q(pitch,s*a('AnkleYaw'),roll)));
    put(dest+'Toe',q(toes));
  }
  return out;
}

/** Accept a Frustum scene human, library item, pose key or flat joints object.
 * Returns a fresh Viewfinder actor.j. Apply obj.rotY separately as actor.yaw.
 */
export function convertFrustumPose(input) {
  return convert(unpack(input));
}

const handMap = {
  relaxed:'relax', relax:'relax', grip:'fist', open:'open', fist:'fist', point:'point',
  peace:'peace', pinch:'relax', flat:'open', ok_sign:'relax', rock_horns:'peace',
  finger_gun:'point', frame_l:'point', thumbs_up:'fist', pinky_up:'relax', claw:'open', three:'open'
};
export function convertFrustumHands(input) {
  const {obj,j,row} = unpack(input);
  const [left='relax',right='relax'] = (row?.[7] || 'relax').split(' ');
  const shape = (src,fallback) => {
    const v = j[src+'HandPose'] ?? obj[src+'HandPose'];
    if (typeof v === 'string' && Object.hasOwn(handMap,v)) return handMap[v];
    if (Array.isArray(v?.f) && v.f.length===4) {
      const raised = v.f.map(row => Array.isArray(row) && num(row[1]) > -42);
      if (raised.every(Boolean)) return 'open';
      if (!raised.some(Boolean)) return 'fist';
      if (raised[0] && raised.slice(2).every(x=>!x)) return raised[1] ? 'peace' : 'point';
    }
    return fallback;
  };
  return {l:shape('r',left),r:shape('l',right)};
}

// Corrections for this mannequin's shorter arms, narrower shoulders, feet
// and single spine bearing. They fix support points and hand contacts in the
// selectable library only. Raw scene imports retain the original joint edits.
const fitted = {
  lib_stand: {lAnkle:[2.94,1.5,-3], rAnkle:[2.94,-1.5,3]},
  lib_hips: {
    lShoulder:[67.85,-37.21,68.76], lElbow:[-109.99,51,0], lWrist:[25.86,8.74,26.6],
    rShoulder:[67.85,37.21,-68.76], rElbow:[-109.99,-51,0], rWrist:[25.86,-8.74,-26.6],
    lAnkle:[4.33,6.33,-13.08],
    rAnkle:[4.33,-6.33,13.08],
  },
  lib_cross: {
    lShoulder:[-65.42,-83.78,-20.79], lElbow:[-78.89,36,0], lWrist:[-10.81,6.55,-19.71],
    rShoulder:[-79.32,83.06,15.87], rElbow:[-104.4,-51,0], rWrist:[-1.05,-5.92,4.51],
    lAnkle:[3.57,4.44,-9.03],
    rAnkle:[3.91,-5.39,11.05],
  },
  lib_lookback: {lAnkle:[-4.49,12.4,-3.04], rAnkle:[13.11,-4.47,2.96]},
  lib_casual: {lAnkle:[3.84,7.94,-7.07], rAnkle:[9.08,-4.84,16.01]},
  lib_wave: {lElbow:[-38.35,-63,0], lWrist:[-1,-7.44,2.66], lAnkle:[4.33,6.33,-13.08], rAnkle:[3.91,-5.39,11.05]},
  lib_behind: {
    lShoulder:[46.32,-48.55,6.19], lElbow:[-55.79,90,0], lWrist:[15.49,29.28,-10.46],
    rShoulder:[49.07,51.43,-6.49], rElbow:[-48.87,-90,0], rWrist:[19.3,-26.81,23.52],
    lAnkle:[3.29,3.47,-7.01],
    rAnkle:[3.29,-3.47,7.01],
  },
  lib_scurve: {
    lHip:[-17.86,14.6,16.5], lKnee:[43.68,0,0], lAnkle:[-13.92,-8.66,-14.67],
    rHip:[-34.57,14.17,-7.12], rKnee:[53.39,0,0], rAnkle:[-22.77,-11.02,5.23],
  },
  lib_sit: {
    lShoulder:[4.09,-31.69,9.6], lElbow:[-70.97,-72,0], lWrist:[15.07,-1.41,20.87],
    rShoulder:[4.09,31.69,-9.6], rElbow:[-70.97,72,0], rWrist:[15.07,1.41,-20.87],
    lAnkle:[2.87,-1,-0.24],
    rAnkle:[2.87,1,0.24],
  },
  lib_ledge: {
    lShoulder:[26.95,-32.17,16.27], lElbow:[-16.32,-39,0], lWrist:[5.05,2.78,77.05],
    rShoulder:[26.95,32.17,-16.27], rElbow:[-16.32,39,0], rWrist:[5.05,-2.78,-77.05],
  },
  lib_hugknee: {
    pelvis:[-23,0,0], torso:[47,0,0],
    lShoulder:[-46.4,-61.99,45.78], lElbow:[-86.19,57,0], lWrist:[14.01,-5.27,-45.92],
    rShoulder:[9.48,72.45,-99.07], rElbow:[-72.62,-48,0], rWrist:[-18.68,-12.02,31.87],
    lHip:[-113.43,-1.08,-1.5], lKnee:[106.1,0,0], lAnkle:[30.51,6.25,-1.84],
    rHip:[-113.98,0.48,-2.96], rKnee:[107.42,0,0], rAnkle:[29.45,-2.63,-1.84],
  },
  lib_lotus: {
    lShoulder:[14.44,-12.19,33.35], lElbow:[-81.14,-54,0], lWrist:[21.93,-5.42,-4.8],
    rShoulder:[16.98,10.05,-34.9], rElbow:[-86.94,54,0], rWrist:[27.13,4.38,2.86],
    lHip:[-174.4,57.3,85.4], lKnee:[145.6,0,0], lAnkle:[41,8,3],
    rHip:[-177.4,-46.6,-85.5], rKnee:[126.6,0,0], rAnkle:[22,10,-1],
  },
  lib_crossleg: {
    pelvis:[-19,3,10], torso:[13.55,2.76,-8.63],
    lShoulder:[-45.56,-33.15,-12.48], lElbow:[-53.92,-57,0], lWrist:[-12.25,1.03,-31.68],
    rShoulder:[6.8,28.67,-26.82], rElbow:[-67.69,-33,0], rWrist:[0.64,-1.95,-15.72],
    lHip:[-86.5,39.8,-26.1], lKnee:[87.4,0,0], lAnkle:[30,0,0],
    rHip:[-62.1,18.9,-6.5], rKnee:[96.3,0,0], rAnkle:[-12,-9.3,11.3],
  },
  lib_seiza: {
    lShoulder:[11.56,-32.22,8.34], lElbow:[-70.94,-69,0], lWrist:[23.51,-2.23,7.12],
    rShoulder:[11.56,32.22,-8.34], rElbow:[-70.94,69,0], rWrist:[23.51,2.23,-7.12],
    lHip:[-62.27,-12.07,-0.67], lKnee:[152.26,0,0], lAnkle:[63.87,-13.2,6.56],
    rHip:[-62.27,12.07,0.67], rKnee:[152.26,0,0], rAnkle:[63.87,13.2,-6.56],
  },
  lib_sidefloor: {
    lShoulder:[55.96,-14.83,45.37], lElbow:[-19.97,24,0], lWrist:[-16.63,-16.5,69.83],
    rShoulder:[-2.25,14.27,-18.34], rElbow:[-37.64,54,0], rWrist:[-2.15,4.08,-8.2],
    lHip:[-174.4,57.3,85.4], lKnee:[145.6,0,0], lAnkle:[41,8,3],
    rHip:[-177.4,-46.6,-85.5], rKnee:[126.6,0,0], rAnkle:[22,10,-1],
  },
  lib_walk: {lAnkle:[0.52,4.45,-6.55], rAnkle:[8.33,-2.92,6.7]},
  lib_heroland: {
    lHip:[4.26,1.42,13.01], lKnee:[89.86,0,0], lAnkle:[47.44,-7.86,10.5],
    rHip:[-88.66,-3.94,-25.66], rKnee:[86.08,0,0], rAnkle:[1.73,13.76,-3.06],
  },
  lib_kick: {lAnkle:[-31.7,26.23,-18.06]},
  lib_sword: {
    lShoulder:[-27.54,-53.45,129.05], lElbow:[-93.75,90,0], lWrist:[-29.62,34.28,9.53],
    rShoulder:[-88.41,55.93,-28.37], rElbow:[-95.1,66,0], rWrist:[-14.13,10.53,-24.75],
    lHip:[7.79,31.62,35.9], lKnee:[29.83,0,0], lAnkle:[-23.24,-27.73,-26.36],
    rHip:[-48.43,1.56,-22.49], rKnee:[55.42,0,0], rAnkle:[-5.57,4.1,15.86],
  },
  lib_archer: {
    lShoulder:[-24.72,-79.83,118.3], lElbow:[-119.99,90,0], lWrist:[-40.86,31.73,35.06],
    rShoulder:[-73.47,18.56,-50.36], rElbow:[-2.7,-27,0], rWrist:[-74.84,0.79,-5.56],
    lAnkle:[5.98,8.97,-19.24],
    rAnkle:[5.98,-8.97,19.24],
  },
  lib_guard: {
    lHip:[7.21,25.02,28.93], lKnee:[36.86,0,0], lAnkle:[-21.97,-14.32,-19.34],
    rHip:[-45.85,-4.81,-22.75], rKnee:[50.38,0,0], rAnkle:[-5.9,11.55,12.61],
  },
  lib_lean: {lAnkle:[-7.1,8.77,-13.16], rAnkle:[2.33,-5.12,12.76]},
  lib_think: {
    lShoulder:[-74.35,-31.39,-18.72], lElbow:[-123.07,51,0], lWrist:[10.73,2.63,-6.34],
    lAnkle:[2.94,1.5,-3],
    rAnkle:[2.94,-1.5,3],
  },
  lib_salute: {
    lShoulder:[-113.9,-53.28,30.13], lElbow:[-83.69,51,0], lWrist:[1.06,2.63,-36.25],
    lAnkle:[2.94,1.5,-3],
    rAnkle:[2.94,-1.5,3],
  },
  lib_hold: {lAnkle:[2.94,1.5,-3], rAnkle:[2.94,-1.5,3]},
  lib_stretch: {lAnkle:[4.33,6.33,-13.08], rAnkle:[4.33,-6.33,13.08]},
  lib_shy: {
    lShoulder:[-80.79,-29.53,-1.19], lElbow:[-123.95,63,0], lWrist:[-10,0.61,21.63],
    rShoulder:[-84.19,29.71,3.5], rElbow:[-128,-60,0], rWrist:[-6.69,-2.01,-27.99],
    lAnkle:[3.29,3.47,-7.01],
    rAnkle:[3.29,-3.47,7.01],
  },
  lib_point: {lAnkle:[4.81,7.24,-15.12], rAnkle:[4.81,-7.24,15.12]},
  lib_lookup: {lAnkle:[2.94,1.5,-3], rAnkle:[2.94,-1.5,3]},
  stand: {lAnkle:[2.94,1.5,-3], rAnkle:[2.94,-1.5,3]},
  walk: {lAnkle:[-2.81,6.07,-2.87], rAnkle:[8.1,-4.22,2.91]},
  sit: {
    lShoulder:[12.66,-27.26,14.86], lElbow:[-79.22,-72,0], lWrist:[12.29,-1.34,19.91],
    rShoulder:[12.66,27.26,-14.86], rElbow:[-79.22,72,0], rWrist:[12.29,1.34,-19.91],
    lAnkle:[2.87,2,-0.14],
    rAnkle:[2.87,-2,0.14],
  },
  wave: {lElbow:[-22.35,-72,0], lWrist:[-0.57,-6.89,2.83], lAnkle:[3,1.99,-4], rAnkle:[3,-1.99,4]},
  ledge: {
    lShoulder:[31.29,-29.56,20.62], lElbow:[-21.03,-39,0], lWrist:[3.89,2.07,74.99],
    rShoulder:[31.29,29.56,-20.62], rElbow:[-21.03,39,0], rWrist:[3.89,-2.07,-74.99],
  },
  lean: {lAnkle:[-8.19,8.95,-6.07], rAnkle:[1.62,-6.71,5.91]},
  hero_land: {
    rShoulder:[-57.635,0.56,-15.987],
    lHip:[4.26,1.42,13.01], lKnee:[89.86,0,0], lAnkle:[47.44,-7.86,10.5],
    rHip:[-89.5,-6.16,-25.19], rKnee:[87.3,0,0], rAnkle:[0.89,13.3,-5.51],
  },
  tiptoe: {lAnkle:[44.82,-2.01,-2.23], rAnkle:[44.82,2.01,2.23]},
};

export const frustumPoses = all.map(([mossId,name,family,tagline,drop,,tags]) => ({
  id:'moss_'+mossId, mossId, name, group:'陆玹玙', family, tagline, tags:tags.split(', '),
  j:{...convertFrustumPose(mossId), ...fitted[mossId]}, hands:convertFrustumHands(mossId),
  // Negative source drops move the hip centre. This rig already fits the
  // lowest point to the floor, so only airborne poses need extra height.
  y:drop>.12 ? drop : 0
}));
