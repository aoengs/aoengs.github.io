// Authored poses are used at their native proportions. The two fighters face
// right in the artwork. Each tuple is [left, top, right, bottom, pivotX, soleY]
// in source pixels, with exclusive right/bottom. The pose pivots track weight
// transfers, so the front glove and the back foot never drive auto-centering.
const blue = [
  [ 74,   0, 353, 313,  208, 307], //  0 stance
  [510,   0, 742, 318,  620, 310], //  1 passing step
  [945,  17,1167, 310, 1041, 307], //  2 high guard
  [ 41, 321, 379, 625,  186, 620], //  3 lead jab
  [442, 350, 824, 624,  612, 619], //  4 rear cross
  [965, 310,1153, 637,  967, 632], //  5 rising fist
  [ 59, 625, 389, 938,  142, 935], //  6 high kick
  [430, 701, 825, 926,  573, 918], //  7 low sweep
  [947, 691,1140, 923, 1040, 918], //  8 low guard
  [118, 938, 307,1190,  207,1184], //  9 jump tuck
  [475, 951, 773,1251,  629,1243], // 10 recoil
  [846,1137,1249,1234, 1028,1228], // 11 grounded
  [ 69,  56, 353, 316,  205, 310], // 12 planted, lowered guard
  [451,  74, 766, 308,  612, 302], // 13 forward burst
  [927,   2,1141, 320, 1033, 313], // 14 leading step
  [ 43, 337, 348, 627,  193, 621], // 15 partial jab
  [456, 332, 764, 627,  615, 620], // 16 charge
  [851, 339,1207, 624, 1027, 617], // 17 release
  [118, 629, 280, 946,  178, 940], // 18 raised knee
  [458, 632, 790, 925,  579, 919], // 19 aerial kick
  [861, 659,1206, 894, 1024, 889], // 20 diving punch
  [ 78, 960, 381,1219,  218,1213], // 21 airborne recoil
  [481, 970, 721,1252,  596,1245], // 22 body hit
  [924, 902,1145,1254, 1020,1249]  // 23 victory
];
const red = [
  [ 90,   0, 345, 319,  211, 313],
  [500,   0, 730, 322,  620, 316],
  [915,   0,1172, 313, 1048, 312],
  [ 48, 321, 390, 626,  199, 623],
  [444, 329, 818, 631,  608, 624],
  [910, 313,1143, 642,  953, 636],
  [ 29, 626, 417, 941,  157, 936],
  [451, 687, 833, 934,  585, 925],
  [944, 678,1150, 940, 1044, 934],
  [ 73, 941, 310,1214,  207,1208],
  [420, 952, 725,1254,  620,1251],
  [781,1162,1244,1254, 1011,1251],
  [ 83,  36, 347, 321,  210, 315],
  [464,  38, 793, 322,  636, 315],
  [941,   1,1164, 327, 1046, 321],
  [ 54, 330, 346, 633,  201, 629],
  [465, 325, 775, 637,  619, 631],
  [863, 330,1212, 636, 1040, 630],
  [ 90, 633, 284, 955,  191, 949],
  [438, 638, 815, 927,  583, 921],
  [906, 635,1177, 918, 1015, 916],
  [ 32, 977, 400,1239,  223,1232],
  [516, 950, 714,1253,  611,1247],
  [901, 919,1159,1254, 1041,1248]
];

const sheets = ['blue', 'blue2', 'red', 'red2'].map(name => {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  return image;
});
export const fightersReady = Promise.all(sheets.map(image => image.decode()));

// Time the pose changes against the actual contact window of each move.
// The contact drawing stays on screen through hit stop.
function attackPose(p) {
  const f = p.progress;
  const wind = f / p.activeStart;
  const recover = (f - p.activeEnd) / (1 - p.activeEnd);
  switch (p.variant) {
    case 'jab':
    case 'cross':
      if (wind < .45) return 12;
      if (wind < 1) return 15;
      if (recover < .17) return p.variant === 'cross' ? 4 : 3;
      return recover < .68 ? 15 : 0;
    case 'uppercut':
      if (wind < .35) return 12;
      if (wind < .88) return 8;
      if (recover < .15) return 5;
      return recover < .53 ? 18 : recover < .8 ? 12 : 0;
    case 'roundhouse':
      if (wind < .4) return 12;
      if (wind < 1) return 18;
      if (recover < .15) return 6;
      return recover < .57 ? 18 : recover < .82 ? 12 : 0;
    case 'sweep':
      if (wind < .95) return 8;
      return recover < .15 ? 7 : recover < .83 ? 8 : 12;
    case 'airKick':
      return wind < .92 || recover > .17 ? 9 : 19;
    case 'airPunch':
      return wind < .92 || recover > .17 ? 9 : 20;
    case 'bolt':
      if (wind < .24) return 12;
      if (wind < 1) return 16;
      return recover < .30 ? 17 : recover < .58 ? 15 : recover < .82 ? 12 : 0;
    case 'blaze':
      if (wind < .27) return 12;
      if (wind < .95) return 16;
      if (recover < 0 && !p.connected) return 13;
      return recover < .28 ? 4 : recover < .57 ? 15 : recover < .83 ? 12 : 0;
    default: return 0;
  }
}

function pose(p, t) {
  switch (p.state) {
    case 'punch':
    case 'kick':
    case 'special': return attackPose(p);
    case 'walk': {
      // Opposite leads on alternate strides, with a planted frame in between.
      const stride = Math.floor(p.stateTime * 11) % 6;
      return (p.vx * p.dir >= 0 ? [1, 14, 0, 14, 1, 0] : [14, 1, 0, 1, 14, 0])[stride];
    }
    case 'block': return p.crouching ? 8 : 2;
    case 'crouch': return 8;
    case 'jump': return Math.abs(p.vy) > 895 ? 18 : 9;
    case 'hit':
      if (p.progress > .77) return 12;
      return p.duration === 18 ? 22 : 10;
    case 'down':
    case 'ko':
      if (p.airborne) return 21;
      if (p.state === 'down' && p.progress > .86) return 8;
      return 11;
    case 'win': return p.progress < .18 ? 12 : p.progress < .55 ? 16 : 23;
    default: {
      // Guard dips are offset between players so idle opponents don't mirror.
      const beat = (t + p.id * .73) % 1.72;
      return p.stateTime > .18 && beat < .165 ? 12 : 0;
    }
  }
}

export function drawFighter(ctx, p, t = 0) {
  const redSide = p.id === 2;
  const frame = pose(p, t);
  const image = sheets[(redSide ? 2 : 0) + (frame >= 12 ? 1 : 0)];
  if (!image.complete || !image.naturalWidth) return;
  const [l, top, r, bottom, px, py] = (redSide ? red : blue)[frame];
  const scale = redSide ? 238 / 309 : 238 / 300;
  const left = (l - px) * scale;
  const right = (r - px) * scale;
  const dir = p.dir;
  let x = p.x, y = p.y;
  if (p.state === 'idle') {
    x += 1.8 * Math.sin(t * 5.1 + p.id * 1.85);
  } else if (p.state === 'walk') {
    y -= 2.5 * Math.abs(Math.sin(p.stateTime * Math.PI * 11 / 3));
  } else if (frame === 9) {
    y -= 12;
  } else if (frame === 5) {
    const lift = Math.sin(Math.PI * Math.max(0, Math.min(1, (p.progress - .23) / .34)));
    y -= lift * 13;
    x += dir * lift * 13;
  } else if (frame === 13) {
    y -= 6;
  }
  // Keep the whole silhouette visible near a wall, especially long KO poses.
  const from = dir > 0 ? left : -right;
  const to = dir > 0 ? right : -left;
  x = Math.max(-from, Math.min(1280 - to, x));

  ctx.save();
  ctx.translate(x, y);
  if (dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(image, l, top, r - l, bottom - top,
    left, (top - py) * scale, right - left, (bottom - top) * scale);
  ctx.restore();
}
