/**
 * WebGL2 Fisheye Room Scene + 15 Project Icons Lying Flat on the Floor
 * with Physically Locked 3D Depth Mouse Parallax
 *
 * - Pass 1 (Room): Renders the sunlit red-carpet Cycles fisheye room
 *   (`assets/scene/fisheye-room-bg.jpg`) using its exact inverse-view-distance
 *   depth map (`assets/scene/fisheye-depth-bg.png`) and exact Blender
 *   `FISHEYE_EQUISOLID` reprojection for smooth, weighted 3D mouse-move depth.
 * - Pass 2 (Floor Icons): Places all 15 curated projects flat on the wooden
 *   herringbone floor (`z = 0.38`, `normal = [0, 0, 1]`) surrounding the red
 *   carpet, projected through the EXACT same shifted Blender camera so every
 *   icon stays bolted to its floorboards with zero slip or nausea.
 * - Interactions: Exact 3D equisolid ray-floor picking, 4:3 rectangular
 *   preview beside the cursor on hover, synchronized fly-to-center zoom-in
 *   on click, and reverse zoom-out on Back.
 */

import {
  BLENDER_CAMERA,
  PORTRAIT_BLENDER_CAMERA,
  PORTRAIT_ROOM_PROPS,
  PROJECTS,
  PROJECT_GROUPS,
  ROOM_PROPS,
  ROOM_SCENE_CONFIG,
  buildFloorObjectsLayout,
  mergeProjectMeta,
  projectRoomPointToNdc,
  unprojectNdcToRoomRay,
} from './projects.js';
import { COMPILED_PROJECTS } from './projects-content.js';
import { parseFrontmatter } from './markdown.js';

// ---------- Shaders: Pass 1 — Exact Depth-Locked 3D Parallax Fisheye Room ----------

const ROOM_VS_SRC = `#version 300 es
precision highp float;

in vec2 aPos;
out vec2 vNdc;

void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const ROOM_FS_SRC = `#version 300 es
precision highp float;

in vec2 vNdc;

uniform sampler2D uRoomTex;
uniform sampler2D uDepthTex;
uniform vec2 uCoverScale;
uniform vec2 uCamCenter;
uniform vec2 uCamAnchor;
uniform float uCamZoom;
uniform float uRoomLoaded;
uniform float uDepthLoaded;
uniform vec2 uCamShift;      // Live 3D camera shift (right, up) in Blender world units
uniform float uFisheyeLens;  // 13.41 mm
uniform vec2 uSensorHalf;    // (18.0, 10.125) mm
uniform float uInvDepthMax;  // 0.16 (matches Cycles inverse-distance depth pass)

// Pure circular lighting hover glows on mushroom lamps, laptop & soft gallery wall art spot (zero rectangles!)
uniform float uDeskLampGlow;
uniform float uDresserLampGlow;
uniform float uNightLampGlow;
uniform float uLaptopGlow;
uniform vec2 uDresserLampUv;
uniform vec2 uLaptopUv;
uniform vec4 uWallHighlight;    // (cx, cy, spotRx, spotRy)
uniform float uWallHighlightAmt;

out vec4 outColor;

vec2 camVecToUv(vec3 v) {
  float rxy = length(v.xy);
  float theta = atan(rxy, max(0.05, v.z));
  float rMm = 2.0 * uFisheyeLens * sin(theta * 0.5);
  vec2 dir = (rxy > 1e-5) ? (v.xy / rxy) : vec2(0.0);
  vec2 imgNdc = (rMm * dir) / uSensorHalf;
  return vec2(0.5 + imgNdc.x * 0.5, 0.5 - imgNdc.y * 0.5);
}

vec2 origUvAtInvD(vec3 ray, vec2 shift, float shiftSq, float b, float invD) {
  float dist = 1.0 / max(invD, 0.018);
  float disc = max(0.01, dist * dist - shiftSq + b * b);
  float dPrime = max(0.5, sqrt(disc) - b);
  vec3 origPt = ray * dPrime + vec3(shift.x, shift.y, 0.0);
  return camVecToUv(origPt);
}

void main() {
  vec2 zNdc = uCamCenter + (vNdc - uCamAnchor) / max(1.0, uCamZoom);
  vec2 baseImgNdc = zNdc * uCoverScale;
  vec2 baseUv = vec2(0.5 + baseImgNdc.x * 0.5, 0.5 - baseImgNdc.y * 0.5);

  vec2 uv = baseUv;
  vec2 shift = uCamShift * uDepthLoaded;
  if (length(shift) > 1e-4) {
    // Exact Blender Cycles FISHEYE_EQUISOLID inverse ray from shifted camera
    vec2 xyMm = baseImgNdc * uSensorHalf;
    float rMm = length(xyMm);
    float sinHalf = min(0.999, rMm / (2.0 * uFisheyeLens));
    float theta = 2.0 * asin(sinHalf);
    vec2 dir2 = (rMm > 1e-5) ? (xyMm / rMm) : vec2(0.0);
    vec3 ray = vec3(sin(theta) * dir2, cos(theta));

    float shiftSq = dot(shift, shift);
    float b = dot(ray.xy, shift);

    // Near-to-far 2.5D raymarch along the exact shifted equisolid camera ray:
    // Finds the TRUE frontmost occluding surface (zero head-edge bite!) and
    // locks floorboards 1:1 with Pass 2's flat floor icons across the entire FOV.
    const int STEPS = 20;
    float invNear = 0.148;
    float invFar = 0.020;

    float prevTest = invNear;
    float hitTest = invFar;
    bool hit = false;

    for (int i = 0; i <= STEPS; i++) {
      float t = float(i) / float(STEPS);
      float testInvD = mix(invNear, invFar, t);
      vec2 suv = clamp(origUvAtInvD(ray, shift, shiftSq, b, testInvD), vec2(0.001), vec2(0.999));
      float sceneInvD = texture(uDepthTex, suv).r * uInvDepthMax;
      if (sceneInvD >= testInvD) {
        hitTest = testInvD;
        hit = true;
        break;
      }
      prevTest = testInvD;
    }

    if (hit) {
      // 5-step binary refinement for sub-pixel intersection precision
      float lo = hitTest;
      float hi = prevTest;
      for (int j = 0; j < 5; j++) {
        float mid = 0.5 * (lo + hi);
        vec2 muv = clamp(origUvAtInvD(ray, shift, shiftSq, b, mid), vec2(0.001), vec2(0.999));
        float midScene = texture(uDepthTex, muv).r * uInvDepthMax;
        if (midScene >= mid) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      float finalInvD = lo;
      uv = origUvAtInvD(ray, shift, shiftSq, b, finalInvD);

      // Disocclusion cliff cleanup: if the ray grazed the stretched side-wall of a sharp
      // foreground silhouette (e.g. William's hair over the red rug), step cleanly to the
      // background surface so zero 1px dark hair fringe streaks onto the carpet!
      vec2 texel = vec2(1.0 / 1280.0, 1.0 / 720.0) * 2.2;
      float dC = texture(uDepthTex, clamp(uv, vec2(0.001), vec2(0.999))).r * uInvDepthMax;
      float d0 = texture(uDepthTex, clamp(uv + vec2( texel.x,  0.0), vec2(0.001), vec2(0.999))).r * uInvDepthMax;
      float d1 = texture(uDepthTex, clamp(uv + vec2(-texel.x,  0.0), vec2(0.001), vec2(0.999))).r * uInvDepthMax;
      float d2 = texture(uDepthTex, clamp(uv + vec2( 0.0,  texel.y), vec2(0.001), vec2(0.999))).r * uInvDepthMax;
      float d3 = texture(uDepthTex, clamp(uv + vec2( 0.0, -texel.y), vec2(0.001), vec2(0.999))).r * uInvDepthMax;
      float dMax = max(dC, max(max(d0, d1), max(d2, d3)));
      float dMin = min(dC, min(min(d0, d1), min(d2, d3)));
      if ((dMax - dMin) > 0.022 && finalInvD < (dMax - 0.012)) {
        // Sample cleanly from the true background plane (e.g. red carpet) just outside the foreground edge!
        vec2 bgUv = origUvAtInvD(ray, shift, shiftSq, b, dMin);
        // Step 2 pixels further toward background away from the foreground peak if still on the rim
        vec2 grad = vec2(d0 - d1, d2 - d3);
        float gLen = length(grad);
        if (gLen > 1e-4) {
          bgUv -= (grad / gLen) * texel * 1.15;
        }
        uv = bgUv;
      }
    } else {
      float fallbackInvD = texture(uDepthTex, clamp(baseUv, vec2(0.001), vec2(0.999))).r * uInvDepthMax;
      uv = origUvAtInvD(ray, shift, shiftSq, b, fallbackInvD);
    }
  }

  vec2 clamped = clamp(uv, vec2(0.0005), vec2(0.9995));
  vec3 roomCol = texture(uRoomTex, clamped).rgb;

  // Warm cozy circular golden mushroom lamp blooms & laptop wake glow on hover
  if (uDeskLampGlow > 0.002) {
    vec2 dl = (uv - vec2(0.131, 0.201)) / vec2(0.072, 0.128);
    float pool = exp(-dot(dl, dl) * 1.35);
    vec2 dome = (uv - vec2(0.131, 0.195)) / vec2(0.022, 0.042);
    float hot = exp(-dot(dome, dome) * 2.2);
    roomCol += vec3(0.34, 0.23, 0.09) * pool * uDeskLampGlow + vec3(0.30, 0.22, 0.10) * hot * uDeskLampGlow;
  }
  if (uDresserLampGlow > 0.002) {
    vec2 dr = (uv - uDresserLampUv) / vec2(0.068, 0.120);
    float pool = exp(-dot(dr, dr) * 1.45);
    vec2 dome = (uv - (uDresserLampUv - vec2(0.0, 0.002))) / vec2(0.020, 0.036);
    float hot = exp(-dot(dome, dome) * 2.3);
    roomCol += vec3(0.34, 0.23, 0.09) * pool * uDresserLampGlow + vec3(0.30, 0.22, 0.10) * hot * uDresserLampGlow;
  }
  if (uNightLampGlow > 0.002) {
    vec2 nl = (uv - vec2(0.918, 0.858)) / vec2(0.072, 0.128);
    float pool = exp(-dot(nl, nl) * 1.40);
    vec2 dome = (uv - vec2(0.918, 0.856)) / vec2(0.022, 0.040);
    float hot = exp(-dot(dome, dome) * 2.3);
    roomCol += vec3(0.34, 0.23, 0.09) * pool * uNightLampGlow + vec3(0.30, 0.22, 0.10) * hot * uNightLampGlow;
  }
  if (uLaptopGlow > 0.002) {
    vec2 lp = (uv - uLaptopUv) / vec2(0.046, 0.064);
    float scr = exp(-dot(lp, lp) * 2.0);
    roomCol += vec3(0.15, 0.20, 0.26) * scr * uLaptopGlow;
  }
  if (uWallHighlightAmt > 0.002) {
    // Soft circular gallery spotlight over hovered wall picture (zero hard rectangular edge!)
    vec2 dw = (uv - uWallHighlight.xy) / max(vec2(0.015), uWallHighlight.zw);
    float spot = exp(-dot(dw, dw) * 1.9);
    roomCol += vec3(0.13, 0.105, 0.07) * spot * uWallHighlightAmt;
  }

  vec3 warmBg = vec3(0.922, 0.898, 0.847);
  vec3 color = mix(warmBg, roomCol, uRoomLoaded);

  // Subtle natural fisheye lens edge vignette
  float vig = smoothstep(1.60, 0.72, length(vNdc * vec2(0.92, 1.0)));
  color *= mix(0.95, 1.0, vig);

  outColor = vec4(color, 1.0);
}
`;

// ---------- Shaders: Pass 2 — Real 3D-Animated Blender Plants (6-Frame Cycles Sprite Sheets!) ----------

const PLANT_ANIM_FS_SRC = `#version 300 es
precision highp float;

in vec2 vNdc;

uniform sampler2D uPlantTex;
uniform vec2 uCoverScale;
uniform vec2 uCamCenter;
uniform vec2 uCamAnchor;
uniform float uCamZoom;
uniform float uPlantLoaded;
uniform float uDepthLoaded;
uniform vec2 uCamShift;
uniform float uFisheyeLens;
uniform vec2 uSensorHalf;
uniform vec4 uPlantCrop;     // (uMin, vMin, uMax, vMax)
uniform float uPlantDist;
uniform float uFrameA;
uniform float uFrameB;
uniform float uFrameMix;
uniform float uNumFrames;

out vec4 outColor;

vec2 camVecToUv(vec3 v) {
  float rxy = length(v.xy);
  float theta = atan(rxy, max(0.05, v.z));
  float rMm = 2.0 * uFisheyeLens * sin(theta * 0.5);
  vec2 dir = (rxy > 1e-5) ? (v.xy / rxy) : vec2(0.0);
  vec2 imgNdc = (rMm * dir) / uSensorHalf;
  return vec2(0.5 + imgNdc.x * 0.5, 0.5 - imgNdc.y * 0.5);
}

vec2 origUvAtDist(vec3 ray, vec2 shift, float shiftSq, float b, float dist) {
  float disc = max(0.01, dist * dist - shiftSq + b * b);
  float dPrime = max(0.5, sqrt(disc) - b);
  vec3 origPt = ray * dPrime + vec3(shift.x, shift.y, 0.0);
  return camVecToUv(origPt);
}

vec4 samplePlantFrame(vec2 local, float frameIdx) {
  float uSafe = clamp(local.x, 0.002, 0.998);
  float vSafe = clamp(local.y, 0.002, 0.998);
  float sheetU = (frameIdx + uSafe) / uNumFrames;
  return texture(uPlantTex, vec2(sheetU, vSafe));
}

void main() {
  if (uPlantLoaded < 0.005) discard;

  vec2 zNdc = uCamCenter + (vNdc - uCamAnchor) / max(1.0, uCamZoom);
  vec2 baseImgNdc = zNdc * uCoverScale;
  vec2 baseUv = vec2(0.5 + baseImgNdc.x * 0.5, 0.5 - baseImgNdc.y * 0.5);

  // Fast padded bounding box early-out
  if (
    baseUv.x < uPlantCrop.x - 0.04 || baseUv.x > uPlantCrop.z + 0.04 ||
    baseUv.y < uPlantCrop.y - 0.05 || baseUv.y > uPlantCrop.w + 0.05
  ) {
    discard;
  }

  vec2 uv = baseUv;
  vec2 shift = uCamShift * uDepthLoaded;
  if (length(shift) > 1e-4) {
    vec2 xyMm = baseImgNdc * uSensorHalf;
    float rMm = length(xyMm);
    float sinHalf = min(0.999, rMm / (2.0 * uFisheyeLens));
    float theta = 2.0 * asin(sinHalf);
    vec2 dir2 = (rMm > 1e-5) ? (xyMm / rMm) : vec2(0.0);
    vec3 ray = vec3(sin(theta) * dir2, cos(theta));
    uv = origUvAtDist(ray, shift, dot(shift, shift), dot(ray.xy, shift), uPlantDist);
  }

  vec2 local = (uv - uPlantCrop.xy) / (uPlantCrop.zw - uPlantCrop.xy);
  if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) {
    discard;
  }

  vec4 colA = samplePlantFrame(local, uFrameA);
  vec4 col = colA;
  if (uFrameMix > 0.002) {
    vec4 colB = samplePlantFrame(local, uFrameB);
    // Premultiplied alpha blend between adjacent real 3D Cycles frames
    vec3 premul = mix(colA.rgb * colA.a, colB.rgb * colB.a, uFrameMix);
    float aMix = mix(colA.a, colB.a, uFrameMix);
    col = aMix > 0.002 ? vec4(premul / aMix, aMix) : vec4(0.0);
  }

  float a = col.a * uPlantLoaded;
  if (a < 0.004) discard;

  float vig = smoothstep(1.60, 0.72, length(vNdc * vec2(0.92, 1.0)));
  outColor = vec4(col.rgb * mix(0.95, 1.0, vig), a);
}
`;

// ---------- Shaders: Pass 3 — Individual Jumping Floor Books + Live Contact Shadow ----------

const BOOKS_FS_SRC = `#version 300 es
precision highp float;

in vec2 vNdc;

uniform sampler2D uBooksTex;
uniform vec2 uCoverScale;
uniform vec2 uCamCenter;
uniform vec2 uCamAnchor;
uniform float uCamZoom;
uniform float uBooksLoaded;
uniform float uDepthLoaded;
uniform vec2 uCamShift;
uniform float uFisheyeLens;
uniform vec2 uSensorHalf;
uniform vec4 uBooksCrop;     // (uMin, vMin, uMax, vMax)
uniform vec2 uBooksCenter;   // (cx, cy)
uniform float uBooksDist;
uniform vec2 uHopVec;        // Per-book radial jump direction & height
uniform float uHopScale;     // Per-book perspective scale boost at apex
uniform float uBookHop;      // 0..1 vertical hop arc
uniform float uBookTilt;     // radians playful mid-air tilt
uniform float uRoomAspect;   // Active room aspect (16/9 desktop, 0.50 portrait)

out vec4 outColor;

vec2 camVecToUv(vec3 v) {
  float rxy = length(v.xy);
  float theta = atan(rxy, max(0.05, v.z));
  float rMm = 2.0 * uFisheyeLens * sin(theta * 0.5);
  vec2 dir = (rxy > 1e-5) ? (v.xy / rxy) : vec2(0.0);
  vec2 imgNdc = (rMm * dir) / uSensorHalf;
  return vec2(0.5 + imgNdc.x * 0.5, 0.5 - imgNdc.y * 0.5);
}

vec2 origUvAtDist(vec3 ray, vec2 shift, float shiftSq, float b, float dist) {
  float disc = max(0.01, dist * dist - shiftSq + b * b);
  float dPrime = max(0.5, sqrt(disc) - b);
  vec3 origPt = ray * dPrime + vec3(shift.x, shift.y, 0.0);
  return camVecToUv(origPt);
}

vec4 sampleBooksCrop(vec2 imgUv) {
  vec2 local = (imgUv - uBooksCrop.xy) / (uBooksCrop.zw - uBooksCrop.xy);
  if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) {
    return vec4(0.0);
  }
  return texture(uBooksTex, local);
}

void main() {
  if (uBooksLoaded < 0.005) discard;

  vec2 zNdc = uCamCenter + (vNdc - uCamAnchor) / max(1.0, uCamZoom);
  vec2 baseImgNdc = zNdc * uCoverScale;
  vec2 baseUv = vec2(0.5 + baseImgNdc.x * 0.5, 0.5 - baseImgNdc.y * 0.5);

  if (
    baseUv.x < uBooksCrop.x - 0.12 ||
    baseUv.x > uBooksCrop.z + 0.12 ||
    baseUv.y < uBooksCrop.y - 0.12 ||
    baseUv.y > uBooksCrop.w + 0.12
  ) {
    discard;
  }

  vec2 uv = baseUv;
  vec2 shift = uCamShift * uDepthLoaded;
  if (length(shift) > 1e-4) {
    vec2 xyMm = baseImgNdc * uSensorHalf;
    float rMm = length(xyMm);
    float sinHalf = min(0.999, rMm / (2.0 * uFisheyeLens));
    float theta = 2.0 * asin(sinHalf);
    vec2 dir2 = (rMm > 1e-5) ? (xyMm / rMm) : vec2(0.0);
    vec3 ray = vec3(sin(theta) * dir2, cos(theta));
    uv = origUvAtDist(ray, shift, dot(shift, shift), dot(ray.xy, shift), uBooksDist);
  }

  // 1) Dynamic contact shadow below this individual book (softens as book jumps!)
  vec2 shCenter = uv - vec2(0.003 + uBookHop * 0.014, 0.005 + uBookHop * 0.020);
  float shBlur = 0.002 + uBookHop * 0.008;
  float shMask = (
    sampleBooksCrop(shCenter).a * 0.32 +
    sampleBooksCrop(shCenter + vec2( shBlur,  0.0)).a * 0.17 +
    sampleBooksCrop(shCenter + vec2(-shBlur,  0.0)).a * 0.17 +
    sampleBooksCrop(shCenter + vec2( 0.0,  shBlur * 1.5)).a * 0.17 +
    sampleBooksCrop(shCenter + vec2( 0.0, -shBlur * 1.5)).a * 0.17
  );
  float shadowA = shMask * mix(0.24, 0.11, uBookHop) * uBooksLoaded;

  // 2) Individual book jumping radially toward overhead fisheye camera with playful spin!
  vec2 hopOff = uHopVec * uBookHop;
  float invScale = 1.0 / (1.0 + uBookHop * uHopScale);
  vec2 rel = uv - (uBooksCenter + hopOff);
  vec2 relPx = vec2(rel.x * uRoomAspect, rel.y) * invScale;
  float cs = cos(-uBookTilt);
  float sn = sin(-uBookTilt);
  vec2 rotPx = vec2(relPx.x * cs - relPx.y * sn, relPx.x * sn + relPx.y * cs);
  vec2 bUv = uBooksCenter + vec2(rotPx.x / uRoomAspect, rotPx.y);

  vec4 bk = sampleBooksCrop(bUv);
  float bkA = bk.a * uBooksLoaded;

  float outA = bkA + shadowA * (1.0 - bkA);
  if (outA < 0.004) discard;

  vec3 shCol = vec3(0.09, 0.055, 0.03);
  vec3 rgb = (bk.rgb * bkA + shCol * shadowA * (1.0 - bkA)) / outA;
  float vig = smoothstep(1.60, 0.72, length(vNdc * vec2(0.92, 1.0)));
  outColor = vec4(rgb * mix(0.95, 1.0, vig), outA);
}
`;

// ---------- Shaders: Pass 4 — Spatial 4-Pose Shuffling Subject + Moving Cast Shadow ----------

const SUBJECT_FS_SRC = `#version 300 es
precision highp float;

in vec2 vNdc;

uniform sampler2D uSubjTex;
uniform sampler2D uSubjDepthTex;
uniform vec2 uCoverScale;
uniform vec2 uCamCenter;
uniform vec2 uCamAnchor;
uniform float uCamZoom;
uniform float uSubjLoaded;
uniform float uSubjDepthLoaded;
uniform vec2 uCamShift;
uniform float uFisheyeLens;
uniform vec2 uSensorHalf;
uniform float uInvDepthMax;
uniform vec4 uSubjCrop;      // (uMin, vMin, uMax, vMax)
uniform float uNumPoses;     // 4.0
uniform float uPose;         // Active solid 3D Cycles pose (0..3, zero ghosting!)
uniform vec2 uStepUvOffset;  // Physical foot-step slide + heel lift in room UV during shuffle
uniform float uSubjScale;    // 1.0 on desktop; ~0.34 on mobile chibi mode
uniform vec2 uSubjAnchorUv;  // Center anchor UV on rug (roams on mobile!)
uniform float uSubjFlipX;    // +1.0 or -1.0 facing direction when scampering on mobile
uniform float uSubjHop;      // Bouncy pitter-patter lift in UV space on mobile
uniform float uSubjTilt;     // Playful side-to-side run waddle angle (radians) on mobile
uniform float uRoomAspect;   // Active room texture aspect (16/9 desktop, 0.50 portrait)

out vec4 outColor;

vec2 camVecToUv(vec3 v) {
  float rxy = length(v.xy);
  float theta = atan(rxy, max(0.05, v.z));
  float rMm = 2.0 * uFisheyeLens * sin(theta * 0.5);
  vec2 dir = (rxy > 1e-5) ? (v.xy / rxy) : vec2(0.0);
  vec2 imgNdc = (rMm * dir) / uSensorHalf;
  return vec2(0.5 + imgNdc.x * 0.5, 0.5 - imgNdc.y * 0.5);
}

vec2 origUvAtInvD(vec3 ray, vec2 shift, float shiftSq, float b, float invD) {
  float dist = 1.0 / max(invD, 0.018);
  float disc = max(0.01, dist * dist - shiftSq + b * b);
  float dPrime = max(0.5, sqrt(disc) - b);
  vec3 origPt = ray * dPrime + vec3(shift.x, shift.y, 0.0);
  return camVecToUv(origPt);
}

bool roomUvToLocal(vec2 uv, out vec2 local) {
  local = (uv - uSubjCrop.xy) / (uSubjCrop.zw - uSubjCrop.xy);
  return local.x >= 0.0 && local.x <= 1.0 && local.y >= 0.0 && local.y <= 1.0;
}

vec2 localToSheetUv(vec2 local, float poseIdx) {
  float uSafe = clamp(local.x, 0.002, 0.998);
  float vSafe = clamp(local.y, 0.002, 0.998);
  return vec2((poseIdx + uSafe) / uNumPoses, vSafe);
}

// Crisp body inverse-depth lookup inside a specific pose frame.
// Strictly ignores shadow-catcher pixels (where depth == 0 and alpha < 0.72).
float samplePoseInvD(vec2 suv, float poseIdx) {
  vec2 local;
  if (!roomUvToLocal(suv, local)) return 0.0;
  vec2 sheetUv = localToSheetUv(local, poseIdx);
  float rawInvD = texture(uSubjDepthTex, sheetUv).r * uInvDepthMax;
  float a = texture(uSubjTex, sheetUv).a;
  if (rawInvD < 0.005 && a < 0.72) return 0.0;
  if (rawInvD >= 0.020 && a >= 0.94) return rawInvD;
  vec2 stepPx = vec2(1.5 / 615.0, 1.5 / 605.0);
  float d0 = texture(uSubjDepthTex, localToSheetUv(local + vec2( stepPx.x,  0.0), poseIdx)).r * uInvDepthMax;
  float d1 = texture(uSubjDepthTex, localToSheetUv(local + vec2(-stepPx.x,  0.0), poseIdx)).r * uInvDepthMax;
  float d2 = texture(uSubjDepthTex, localToSheetUv(local + vec2( 0.0,  stepPx.y), poseIdx)).r * uInvDepthMax;
  float d3 = texture(uSubjDepthTex, localToSheetUv(local + vec2( 0.0, -stepPx.y), poseIdx)).r * uInvDepthMax;
  return max(rawInvD, max(max(d0, d1), max(d2, d3)));
}

vec4 evalPoseBody(vec2 baseUv, vec2 shift, vec3 ray, float shiftSq, float b, float poseIdx) {
  vec2 uv = baseUv;
  if (length(shift) > 1e-4) {
    const int STEPS = 32;
    float invNear = 0.148;
    float invFar = 0.044;

    float prevTest = invNear;
    float hitTest = invFar;
    bool hit = false;

    for (int i = 0; i <= STEPS; i++) {
      float t = float(i) / float(STEPS);
      float testInvD = mix(invNear, invFar, t);
      vec2 suv = clamp(origUvAtInvD(ray, shift, shiftSq, b, testInvD), vec2(0.001), vec2(0.999));
      float sceneInvD = samplePoseInvD(suv, poseIdx);
      if (sceneInvD >= testInvD && (i == 0 || sceneInvD <= prevTest + 0.010)) {
        hitTest = testInvD;
        hit = true;
        break;
      }
      prevTest = testInvD;
    }

    if (!hit) return vec4(0.0);

    float lo = hitTest;
    float hi = prevTest;
    for (int j = 0; j < 5; j++) {
      float mid = 0.5 * (lo + hi);
      vec2 muv = clamp(origUvAtInvD(ray, shift, shiftSq, b, mid), vec2(0.001), vec2(0.999));
      float midScene = samplePoseInvD(muv, poseIdx);
      if (midScene >= mid && midScene <= hi + 0.012) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    uv = origUvAtInvD(ray, shift, shiftSq, b, lo);
    float hitScene = samplePoseInvD(clamp(uv, vec2(0.001), vec2(0.999)), poseIdx);
    if (hitScene < 0.02 || abs(hitScene - lo) > 0.014) {
      return vec4(0.0);
    }
  } else {
    if (samplePoseInvD(uv, poseIdx) < 0.006) {
      return vec4(0.0);
    }
  }

  vec2 local;
  if (!roomUvToLocal(uv, local)) return vec4(0.0);
  vec4 subj = texture(uSubjTex, localToSheetUv(local, poseIdx));
  return subj;
}

float samplePoseShadow(vec2 local, float poseIdx) {
  vec2 sheetUv = localToSheetUv(local, poseIdx);
  float d = texture(uSubjDepthTex, sheetUv).r;
  if (d > 0.025) return 0.0;
  float a = texture(uSubjTex, sheetUv).a;
  // Strip Cycles shadow-catcher broad ~10-19% ambient rug tint; preserve crisp cast shadow!
  return smoothstep(0.205, 0.54, a) * 0.44;
}

void main() {
  if (uSubjLoaded < 0.005) discard;

  vec2 zNdc = uCamCenter + (vNdc - uCamAnchor) / max(1.0, uCamZoom);
  vec2 baseImgNdc = zNdc * uCoverScale;
  vec2 baseUv = vec2(0.5 + baseImgNdc.x * 0.5, 0.5 - baseImgNdc.y * 0.5);

  // ---- Mobile / Portrait Chibi Roaming Path (uSubjScale < 0.99) ----
  if (uSubjScale < 0.99) {
    float aspectToSheetX = uRoomAspect / 1.777778;
    vec2 halfBound = vec2(0.19 / max(0.2, aspectToSheetX), 0.32) * uSubjScale + vec2(0.05, 0.04);
    if (
      abs(baseUv.x - uSubjAnchorUv.x) > halfBound.x ||
      abs(baseUv.y - uSubjAnchorUv.y) > halfBound.y
    ) {
      discard;
    }

    vec2 poseCenter = vec2(0.4865, 0.5634);
    // 1) Mini cast shadow anchored on the red rug directly beneath chibi William's feet
    //    (filled continuously under his shoes so hopping upward reveals a seamless shadow!)
    vec2 shRel = vec2((baseUv.x - uSubjAnchorUv.x) * aspectToSheetX * uSubjFlipX, baseUv.y - uSubjAnchorUv.y) / uSubjScale;
    vec2 shRoomUv = poseCenter + shRel;
    float shadowA = 0.0;
    vec2 localRug;
    if (roomUvToLocal(shRoomUv, localRug)) {
      vec2 shSheetUv = localToSheetUv(localRug, uPose);
      float shDepth = texture(uSubjDepthTex, shSheetUv).r;
      float sh = shDepth > 0.025
        ? smoothstep(0.60, 0.78, localRug.y) * 0.34
        : samplePoseShadow(localRug, uPose);
      vec2 rd = (localRug - vec2(0.50, 0.56)) / vec2(0.42, 0.36);
      float rugMask = 1.0 - smoothstep(0.68, 1.0, length(rd));
      shadowA = sh * rugMask * uSubjLoaded;
    }

    // 2) Chibi William body with bouncy running hop & playful waddle tilt (aspect-corrected!)
    vec2 rel = vec2(baseUv.x - uSubjAnchorUv.x, baseUv.y - (uSubjAnchorUv.y - uSubjHop));
    vec2 relPx = vec2(rel.x * uRoomAspect, rel.y);
    float cs = cos(-uSubjTilt);
    float sn = sin(-uSubjTilt);
    vec2 rotPx = vec2(relPx.x * cs - relPx.y * sn, relPx.x * sn + relPx.y * cs);
    vec2 unrot = vec2((rotPx.x / 1.777778) * uSubjFlipX, rotPx.y) / uSubjScale;
    vec2 bodyRoomUv = poseCenter + unrot;

    vec4 body = vec4(0.0);
    vec2 bodyLocal;
    if (roomUvToLocal(bodyRoomUv, bodyLocal) && samplePoseInvD(bodyRoomUv, uPose) > 0.006) {
      body = texture(uSubjTex, localToSheetUv(bodyLocal, uPose));
    }

    float bodyA = body.a * uSubjLoaded;
    float outA = bodyA + shadowA * (1.0 - bodyA);
    if (outA < 0.004) discard;

    vec3 shCol = vec3(0.075, 0.032, 0.024);
    vec3 rgb = (body.rgb * bodyA + shCol * shadowA * (1.0 - bodyA)) / outA;
    float vig = smoothstep(1.60, 0.72, length(vNdc * vec2(0.92, 1.0)));
    outColor = vec4(rgb * mix(0.95, 1.0, vig), outA);
    return;
  }

  // ---- Desktop Full-Size 3D Depth Raymarch Path ----
  if (
    baseUv.x < uSubjCrop.x - 0.03 || baseUv.x > uSubjCrop.z + 0.03 ||
    baseUv.y < uSubjCrop.y - 0.03 || baseUv.y > uSubjCrop.w + 0.03
  ) {
    discard;
  }

  vec2 shift = uCamShift * uSubjDepthLoaded;
  vec3 ray = vec3(0.0, 0.0, 1.0);
  float shiftSq = 0.0;
  float b = 0.0;
  if (length(shift) > 1e-4) {
    vec2 xyMm = baseImgNdc * uSensorHalf;
    float rMm = length(xyMm);
    float sinHalf = min(0.999, rMm / (2.0 * uFisheyeLens));
    float theta = 2.0 * asin(sinHalf);
    vec2 dir2 = (rMm > 1e-5) ? (xyMm / rMm) : vec2(0.0);
    ray = vec3(sin(theta) * dir2, cos(theta));
    shiftSq = dot(shift, shift);
    b = dot(ray.xy, shift);
  }

  // 1) Moving cast shadow on the red carpet plane (exact rug distance ~17.3)
  vec2 rugUv = (length(shift) > 1e-4
    ? origUvAtInvD(ray, shift, shiftSq, b, 1.0 / 17.3)
    : baseUv) - vec2(uStepUvOffset.x, uStepUvOffset.y * 0.35);
  float shadowA = 0.0;
  vec2 localRug;
  if (roomUvToLocal(rugUv, localRug)) {
    float sh = samplePoseShadow(localRug, uPose);
    // Soft foot-region vignette guarantees zero rectangular border seam on the rug
    vec2 rd = (localRug - vec2(0.50, 0.56)) / vec2(0.42, 0.36);
    float rugMask = 1.0 - smoothstep(0.68, 1.0, length(rd));
    shadowA = sh * rugMask * uSubjLoaded;
  }

  // 2) William's 100% solid 3D body with backface-rejected raymarch (zero ghosting!)
  vec4 body = evalPoseBody(baseUv - uStepUvOffset, shift, ray, shiftSq, b, uPose);

  float bodyA = body.a * uSubjLoaded;
  float outA = bodyA + shadowA * (1.0 - bodyA);
  if (outA < 0.004) discard;

  vec3 shCol = vec3(0.075, 0.032, 0.024);
  vec3 rgb = (body.rgb * bodyA + shCol * shadowA * (1.0 - bodyA)) / outA;

  // Match the same subtle room vignette so William blends seamlessly with the carpet lighting
  float vig = smoothstep(1.60, 0.72, length(vNdc * vec2(0.92, 1.0)));
  outColor = vec4(rgb * mix(0.95, 1.0, vig), outA);
}
`;

// ---------- Shaders: Pass 2 — Flat-on-Floor Icons via Exact Blender FISHEYE_EQUISOLID ----------

const FLOOR_OBJ_VS_SRC = `#version 300 es
precision highp float;

in vec2 aGridUv; // [0, 1] x [0, 1]

uniform vec3 uObjPos;      // 3D floor center [X, Y, 0.38]
uniform vec3 uObjRight;    // Unit horizontal right axis on floor
uniform vec3 uObjUp;       // Unit horizontal up axis on floor
uniform vec3 uObjNormal;   // [0, 0, 1] floor normal
uniform float uHalfSize;   // Physical half-width in Blender room units
uniform float uHoverLift;  // Gentle lift up off the floorboards on hover
uniform vec4 uArcParams;   // (rInner, rOuter, thetaLeft, thetaRight); rOuter > rInner enables arc-trapezoid
uniform float uArcFlipV;   // +1.0 upper semicircle (outer=top), -1.0 lower semicircle (inner=top)

uniform vec3 uCamPos;      // Exact Blender camera world position
uniform vec3 uCamRight;    // Exact Blender camera orthonormal basis
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform vec2 uCoverScale;
uniform float uFisheyeLens;
uniform vec2 uSensorHalf;  // (18.0, 10.125) mm

uniform vec2 uCamCenter;   // Synchronized zoom target in NDC
uniform vec2 uCamAnchor;   // Synchronized zoom screen anchor (glides to 0,0)
uniform float uCamZoom;    // Synchronized zoom scale
uniform float uFlatten;    // Smoothly orients flat to viewer only during click-to-zoom

out vec2 vQuad;            // [-1.22 .. +1.22], tile face sits inside [-1 .. +1]^2
out vec3 vNormal;
out float vCamDist;

void main() {
  vec2 quad = (aGridUv * 2.0 - 1.0) * 1.22;
  vec2 local = vec2(quad.x, -quad.y); // +Y up

  vec3 flatRight = uCamRight;
  vec3 flatUp = uCamUp;
  vec3 flatNormal = -uCamForward;

  vec3 rAxis = normalize(mix(uObjRight, flatRight, uFlatten));
  vec3 uAxis = normalize(mix(uObjUp, flatUp, uFlatten));
  vec3 nAxis = normalize(mix(uObjNormal, flatNormal, uFlatten));

  vec3 flatWorldPos = uObjPos
    + nAxis * uHoverLift
    + rAxis * (local.x * uHalfSize)
    + uAxis * (local.y * uHalfSize);

  vec3 worldPos = flatWorldPos;
  if (uArcParams.y > uArcParams.x) {
    float rMid = 0.5 * (uArcParams.x + uArcParams.y);
    float rHalf = 0.5 * (uArcParams.y - uArcParams.x);
    float thMid = 0.5 * (uArcParams.z + uArcParams.w);
    float thHalf = 0.5 * (uArcParams.w - uArcParams.z);
    float rad = rMid + (local.y * uArcFlipV) * rHalf;
    float th = thMid + quad.x * thHalf;
    vec3 arcWorldPos = vec3(cos(th) * rad, sin(th) * rad, uObjPos.z + uHoverLift);
    worldPos = mix(arcWorldPos, flatWorldPos, uFlatten);
  }

  // Exact Blender Cycles FISHEYE_EQUISOLID projection:
  vec3 rel = worldPos - uCamPos;
  float xc = dot(rel, uCamRight);
  float yc = dot(rel, uCamUp);
  float zc = dot(rel, uCamForward);
  float rxy = length(vec2(xc, yc));
  float theta = atan(rxy, max(0.05, zc));
  float rMm = 2.0 * uFisheyeLens * sin(theta * 0.5);
  vec2 dir = (rxy > 1e-5) ? (vec2(xc, yc) / rxy) : vec2(0.0);

  vec2 imgNdc = (rMm * dir) / uSensorHalf;
  vec2 viewNdc = imgNdc / uCoverScale;
  vec2 screenNdc = uCamAnchor + (viewNdc - uCamCenter) * uCamZoom;

  vQuad = quad;
  vNormal = nAxis;
  vCamDist = length(rel);

  gl_Position = vec4(screenNdc, 0.0, 1.0);
}
`;

const FLOOR_OBJ_FS_SRC = `#version 300 es
precision highp float;

in vec2 vQuad;
in vec3 vNormal;
in float vCamDist;

uniform sampler2D uFavTex;
uniform float uHover;
uniform float uAlpha;
uniform float uFavLoaded;
uniform float uFlatten;
uniform float uArcAspect;
uniform vec3 uCardBg;

out vec4 outColor;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float ar = mix(max(1.0, uArcAspect), 1.0, uFlatten);
  vec2 isoP = vec2(vQuad.x * ar, vQuad.y);
  vec2 boxHalf = vec2(ar, 1.0);
  float cornerR = mix(0.16, 0.04, uFlatten);
  float sd = sdRoundBox(isoP, boxHalf, cornerR);

  float fw = max(fwidth(sd), 0.005);
  float faceMask = 1.0 - smoothstep(-fw, fw, sd);

  // Thin physical tile/print edge thickness resting flush on the floorboards
  vec2 bevelOff = vec2(0.024, 0.032) * (1.0 - uFlatten);
  float bevelSd = sdRoundBox(isoP - bevelOff, boxHalf - vec2(0.004), cornerR);
  float bevelMask = (1.0 - smoothstep(-fw, fw, bevelSd)) * (1.0 - faceMask);

  // Tight, realistic floor-contact shadow at rest; softens & expands smoothly when lifted on hover!
  float shDist = mix(0.032, 0.115, uHover);
  vec2 shPos = isoP - vec2(shDist * 0.78, shDist * 1.05);
  float shSd = sdRoundBox(shPos, boxHalf - vec2(0.01), cornerR);
  float shBlur = mix(0.095, 0.28, uHover);
  float shadowMask = (1.0 - smoothstep(-0.02, shBlur, shSd)) * (1.0 - max(faceMask, bevelMask));
  float shadowAlpha = shadowMask * mix(0.36, 0.44, uHover) * (1.0 - uFlatten) * uAlpha;

  // Keep every favicon 1:1 unstretched at the center of curved arc-trapezoids while its brand favBg fills the curved wings cleanly!
  vec2 isoUv = vec2(vQuad.x * 0.5 * ar + 0.5, vQuad.y * 0.5 + 0.5);
  vec2 texUv = clamp(isoUv, vec2(0.01), vec2(0.99));
  vec3 sampledFav = texture(uFavTex, texUv).rgb;
  float wingBlend = smoothstep(0.0, 0.04, isoUv.x) * (1.0 - smoothstep(0.96, 1.0, isoUv.x));
  vec3 favColor = mix(uCardBg, sampledFav, mix(wingBlend, 1.0, uFlatten));
  vec3 placeholder = vec3(0.955, 0.945, 0.918);
  vec3 iconCol = mix(placeholder, favColor, uFavLoaded);

  // Subtle sunlit warm room integration (matches warm window daylight falling across the floor)
  float distFactor = clamp((vCamDist - 18.0) / 18.0, 0.0, 1.0);
  vec3 warmAir = vec3(0.95, 0.91, 0.83);
  iconCol = mix(iconCol, mix(iconCol, warmAir, 0.06), distFactor * (1.0 - uFlatten) * (1.0 - uHover));

  // Crisp hairline edge so light icons read cleanly on sunlit floorboards and dark icons stay sharp
  float rimOuter = smoothstep(-0.060, -0.012, sd) * faceMask;
  float rimInner = (1.0 - smoothstep(0.012, 0.055, -sd)) * faceMask;
  float luma = dot(iconCol, vec3(0.299, 0.587, 0.114));
  float darkRimAmt = mix(0.18, 0.44, uHover) * (1.0 - smoothstep(0.45, 0.85, luma));
  float lightRimAmt = mix(0.14, 0.28, uHover) * smoothstep(0.55, 0.95, luma);

  iconCol = mix(iconCol, vec3(0.98, 0.96, 0.92), rimOuter * darkRimAmt * (1.0 - uFlatten));
  iconCol = mix(iconCol, vec3(0.18, 0.19, 0.16), rimInner * lightRimAmt * (1.0 - uFlatten));
  iconCol = min(vec3(1.0), iconCol + uHover * 0.055 * (1.0 - uFlatten));

  vec3 edgeCol = mix(iconCol * 0.55, vec3(0.22, 0.18, 0.14), 0.35);

  float faceA = faceMask * uAlpha;
  float bevelA = bevelMask * uAlpha * (1.0 - uFlatten);
  vec3 shadowCol = vec3(0.12, 0.08, 0.05);

  vec3 accumRgb = iconCol * faceA + edgeCol * bevelA * (1.0 - faceA);
  float solidA = faceA + bevelA * (1.0 - faceA);
  float outA = solidA + shadowAlpha * (1.0 - solidA);
  if (outA < 0.002) discard;

  vec3 outRgb = (accumRgb + shadowCol * shadowAlpha * (1.0 - solidA)) / outA;
  outColor = vec4(outRgb, outA);
}
`;

// ---------- Math Helpers ----------

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeInCubic(t) {
  return t * t * t;
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 4);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function vSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

// ---------- WebGL Helpers ----------

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile failed: ${info}`);
  }
  return shader;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link failed: ${info}`);
  }
  return prog;
}

function createFullscreenQuadVao(gl, attrLoc) {
  const verts = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(attrLoc);
  gl.vertexAttribPointer(attrLoc, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return vao;
}

function createSharedGridVao(gl, subX, subY, attrLoc) {
  const cols = subX + 1;
  const rows = subY + 1;
  const verts = new Float32Array(cols * rows * 2);

  let ptr = 0;
  for (let iy = 0; iy <= subY; iy++) {
    const ty = iy / subY;
    for (let ix = 0; ix <= subX; ix++) {
      const tx = ix / subX;
      verts[ptr++] = tx;
      verts[ptr++] = ty;
    }
  }

  const indices = new Uint16Array(subX * subY * 6);
  let iPtr = 0;
  for (let iy = 0; iy < subY; iy++) {
    for (let ix = 0; ix < subX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices[iPtr++] = a;
      indices[iPtr++] = c;
      indices[iPtr++] = b;
      indices[iPtr++] = b;
      indices[iPtr++] = c;
      indices[iPtr++] = d;
    }
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(attrLoc);
  gl.vertexAttribPointer(attrLoc, 2, gl.FLOAT, false, 0, 0);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  gl.bindVertexArray(null);
  return { vao, count: indices.length };
}

function createSolidTexture(gl, r = 244, g = 241, b = 232) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([r, g, b, 255])
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function uploadImageTexture(gl, tex, source, anisoExt, maxAniso) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (anisoExt && maxAniso > 1) {
    gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
  }
}

// ---------- High-Res 512px Favicon Canvas Builders ----------

function prepareFaviconImageCanvas(img, favBg = '#faf7f0', favPad = 0.12) {
  const size = 512;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');

  ctx.fillStyle = favBg;
  ctx.fillRect(0, 0, size, size);

  const w = img.naturalWidth || img.width || size;
  const h = img.naturalHeight || img.height || size;
  const padPx = size * favPad;
  const maxBox = size - padPx * 2;
  const scale = favPad === 0 ? Math.max(maxBox / w, maxBox / h) : Math.min(maxBox / w, maxBox / h);
  const drawW = w * scale;
  const drawH = h * scale;
  const dx = (size - drawW) * 0.5;
  const dy = (size - drawH) * 0.5;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
  return off;
}

function renderMonogramFaviconCanvas(project) {
  const size = 512;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');

  const bg = project.favBg || '#f4efe4';
  const ink = project.favInk || '#1c261d';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 4.5;

  switch (project.glyph) {
    case 'ring':
      ctx.beginPath();
      ctx.arc(256, 256, 174, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(256, 256, 134, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'dag':
      ctx.beginPath();
      ctx.moveTo(128, 136);
      ctx.lineTo(256, 256);
      ctx.lineTo(384, 148);
      ctx.moveTo(256, 256);
      ctx.lineTo(256, 396);
      ctx.stroke();
      for (const [x, y] of [[128, 136], [384, 148], [256, 396]]) {
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'wave':
      ctx.beginPath();
      for (let x = 68; x <= 444; x += 6) {
        const y = 256 + Math.sin((x - 68) * 0.034) * 68;
        if (x === 68) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    case 'grid':
      for (const p of [128, 256, 384]) {
        ctx.beginPath();
        ctx.moveTo(p, 72);
        ctx.lineTo(p, 440);
        ctx.moveTo(72, p);
        ctx.lineTo(440, p);
        ctx.stroke();
      }
      break;
    case 'node':
      ctx.beginPath();
      ctx.moveTo(104, 392);
      ctx.lineTo(216, 252);
      ctx.lineTo(388, 136);
      ctx.stroke();
      for (const [x, y] of [[104, 392], [216, 252], [388, 136]]) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    default:
      ctx.strokeRect(64, 64, 384, 384);
      break;
  }
  ctx.restore();

  const label = project.monogram || project.title.slice(0, 2);
  const fontSize = label.length >= 3 ? 176 : 228;
  ctx.fillStyle = ink;
  ctx.font = `400 ${fontSize}px "Libre Caslon Condensed", "Libre Caslon Text", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 268);

  return off;
}

// ---------- Main Initializer ----------

function initFisheyeFloorGallery() {
  const canvas = document.getElementById('sphere-canvas');
  const groupOutlinesSvg = document.getElementById('group-outlines-svg');
  const mobileGallerySvg = document.getElementById('mobile-gallery-svg');
  const mobileGalleryLink = document.getElementById('mobile-gallery-link');
  const mobileGalleryArcPath = document.getElementById('mobile-gallery-arc-path');
  const mobileGalleryHitPath = document.getElementById('mobile-gallery-hit-path');
  const clickArcEl = document.getElementById('subject-click-arc');
  const previewEl = document.getElementById('hover-preview');
  const previewFrame = document.getElementById('hover-preview-frame');
  const previewImg = document.getElementById('hover-preview-img');
  const previewTitle = document.getElementById('hover-preview-title');
  const zoomVeil = document.getElementById('zoom-veil');
  const sigLoader = document.getElementById('sig-loader');
  const navList = document.getElementById('project-nav-list');
  const fallbackSection = document.getElementById('fallback-grid');

  let loaderDismissed = false;
  function dismissSigLoader() {
    if (loaderDismissed) return;
    loaderDismissed = true;
    if (sigLoader) sigLoader.dataset.done = 'true';
  }
  // Failsafe so loader can never hang even if an optional texture fails
  setTimeout(dismissSigLoader, 5000);

  if (!canvas) return;

  let cssWidth = canvas.clientWidth || window.innerWidth;
  let cssHeight = canvas.clientHeight || window.innerHeight;
  let aspect = cssWidth / Math.max(1, cssHeight);
  const resolvedProjects = PROJECTS.map((p) =>
    mergeProjectMeta(p, COMPILED_PROJECTS[p.slug]?.meta)
  );
  let layout = buildFloorObjectsLayout(resolvedProjects, aspect, ROOM_SCENE_CONFIG, BLENDER_CAMERA);

  const navLinks = [];
  if (navList) {
    resolvedProjects.forEach((proj, idx) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `project.html?p=${encodeURIComponent(proj.slug)}#${encodeURIComponent(proj.slug)}`;
      a.textContent = proj.title;
      a.dataset.slug = proj.slug;
      a.dataset.tileIndex = String(idx);
      li.appendChild(a);
      navList.appendChild(li);
      navLinks.push(a);
    });
    if (ROOM_PROPS.wallArtLink) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = ROOM_PROPS.wallArtLink.url;
      a.textContent = `${ROOM_PROPS.wallArtLink.title} (Wall Art)`;
      li.appendChild(a);
      navList.appendChild(li);
    }
    {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = 'about.html';
      a.textContent = 'About William Choi-Kim';
      li.appendChild(a);
      navList.appendChild(li);
    }
  }

  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });

  if (!gl) {
    dismissSigLoader();
    canvas.hidden = true;
    if (fallbackSection) {
      fallbackSection.hidden = false;
      const ul = fallbackSection.querySelector('ul');
      if (ul) {
        resolvedProjects.forEach((proj) => {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = `project.html?p=${encodeURIComponent(proj.slug)}#${encodeURIComponent(proj.slug)}`;
          const img = document.createElement('img');
          img.src = proj.image;
          img.alt = proj.alt;
          img.width = 960;
          img.height = 720;
          img.loading = 'lazy';
          a.appendChild(img);
          li.appendChild(a);
          ul.appendChild(li);
        });
      }
    }
    return;
  }

  // Compile Pass 1 (Room BG), Pass 2 (3D-Animated Plants), Pass 3 (Separate Jumping Books), Pass 4 (Subject), Pass 5 (Icons)
  const roomProg = createProgram(gl, ROOM_VS_SRC, ROOM_FS_SRC);
  const roomVao = createFullscreenQuadVao(gl, gl.getAttribLocation(roomProg, 'aPos'));
  const roomUniforms = {
    uRoomTex: gl.getUniformLocation(roomProg, 'uRoomTex'),
    uDepthTex: gl.getUniformLocation(roomProg, 'uDepthTex'),
    uCoverScale: gl.getUniformLocation(roomProg, 'uCoverScale'),
    uCamCenter: gl.getUniformLocation(roomProg, 'uCamCenter'),
    uCamAnchor: gl.getUniformLocation(roomProg, 'uCamAnchor'),
    uCamZoom: gl.getUniformLocation(roomProg, 'uCamZoom'),
    uRoomLoaded: gl.getUniformLocation(roomProg, 'uRoomLoaded'),
    uDepthLoaded: gl.getUniformLocation(roomProg, 'uDepthLoaded'),
    uCamShift: gl.getUniformLocation(roomProg, 'uCamShift'),
    uFisheyeLens: gl.getUniformLocation(roomProg, 'uFisheyeLens'),
    uSensorHalf: gl.getUniformLocation(roomProg, 'uSensorHalf'),
    uInvDepthMax: gl.getUniformLocation(roomProg, 'uInvDepthMax'),
    uDeskLampGlow: gl.getUniformLocation(roomProg, 'uDeskLampGlow'),
    uDresserLampGlow: gl.getUniformLocation(roomProg, 'uDresserLampGlow'),
    uNightLampGlow: gl.getUniformLocation(roomProg, 'uNightLampGlow'),
    uLaptopGlow: gl.getUniformLocation(roomProg, 'uLaptopGlow'),
    uDresserLampUv: gl.getUniformLocation(roomProg, 'uDresserLampUv'),
    uLaptopUv: gl.getUniformLocation(roomProg, 'uLaptopUv'),
    uWallHighlight: gl.getUniformLocation(roomProg, 'uWallHighlight'),
    uWallHighlightAmt: gl.getUniformLocation(roomProg, 'uWallHighlightAmt'),
  };

  const plantAnimProg = createProgram(gl, ROOM_VS_SRC, PLANT_ANIM_FS_SRC);
  const plantAnimUniforms = {
    uPlantTex: gl.getUniformLocation(plantAnimProg, 'uPlantTex'),
    uCoverScale: gl.getUniformLocation(plantAnimProg, 'uCoverScale'),
    uCamCenter: gl.getUniformLocation(plantAnimProg, 'uCamCenter'),
    uCamAnchor: gl.getUniformLocation(plantAnimProg, 'uCamAnchor'),
    uCamZoom: gl.getUniformLocation(plantAnimProg, 'uCamZoom'),
    uPlantLoaded: gl.getUniformLocation(plantAnimProg, 'uPlantLoaded'),
    uDepthLoaded: gl.getUniformLocation(plantAnimProg, 'uDepthLoaded'),
    uCamShift: gl.getUniformLocation(plantAnimProg, 'uCamShift'),
    uFisheyeLens: gl.getUniformLocation(plantAnimProg, 'uFisheyeLens'),
    uSensorHalf: gl.getUniformLocation(plantAnimProg, 'uSensorHalf'),
    uPlantCrop: gl.getUniformLocation(plantAnimProg, 'uPlantCrop'),
    uPlantDist: gl.getUniformLocation(plantAnimProg, 'uPlantDist'),
    uFrameA: gl.getUniformLocation(plantAnimProg, 'uFrameA'),
    uFrameB: gl.getUniformLocation(plantAnimProg, 'uFrameB'),
    uFrameMix: gl.getUniformLocation(plantAnimProg, 'uFrameMix'),
    uNumFrames: gl.getUniformLocation(plantAnimProg, 'uNumFrames'),
  };

  const booksProg = createProgram(gl, ROOM_VS_SRC, BOOKS_FS_SRC);
  const booksUniforms = {
    uBooksTex: gl.getUniformLocation(booksProg, 'uBooksTex'),
    uCoverScale: gl.getUniformLocation(booksProg, 'uCoverScale'),
    uCamCenter: gl.getUniformLocation(booksProg, 'uCamCenter'),
    uCamAnchor: gl.getUniformLocation(booksProg, 'uCamAnchor'),
    uCamZoom: gl.getUniformLocation(booksProg, 'uCamZoom'),
    uBooksLoaded: gl.getUniformLocation(booksProg, 'uBooksLoaded'),
    uDepthLoaded: gl.getUniformLocation(booksProg, 'uDepthLoaded'),
    uCamShift: gl.getUniformLocation(booksProg, 'uCamShift'),
    uFisheyeLens: gl.getUniformLocation(booksProg, 'uFisheyeLens'),
    uSensorHalf: gl.getUniformLocation(booksProg, 'uSensorHalf'),
    uBooksCrop: gl.getUniformLocation(booksProg, 'uBooksCrop'),
    uBooksCenter: gl.getUniformLocation(booksProg, 'uBooksCenter'),
    uBooksDist: gl.getUniformLocation(booksProg, 'uBooksDist'),
    uHopVec: gl.getUniformLocation(booksProg, 'uHopVec'),
    uHopScale: gl.getUniformLocation(booksProg, 'uHopScale'),
    uBookHop: gl.getUniformLocation(booksProg, 'uBookHop'),
    uBookTilt: gl.getUniformLocation(booksProg, 'uBookTilt'),
    uRoomAspect: gl.getUniformLocation(booksProg, 'uRoomAspect'),
  };

  const subjProg = createProgram(gl, ROOM_VS_SRC, SUBJECT_FS_SRC);
  const subjUniforms = {
    uSubjTex: gl.getUniformLocation(subjProg, 'uSubjTex'),
    uSubjDepthTex: gl.getUniformLocation(subjProg, 'uSubjDepthTex'),
    uCoverScale: gl.getUniformLocation(subjProg, 'uCoverScale'),
    uCamCenter: gl.getUniformLocation(subjProg, 'uCamCenter'),
    uCamAnchor: gl.getUniformLocation(subjProg, 'uCamAnchor'),
    uCamZoom: gl.getUniformLocation(subjProg, 'uCamZoom'),
    uSubjLoaded: gl.getUniformLocation(subjProg, 'uSubjLoaded'),
    uSubjDepthLoaded: gl.getUniformLocation(subjProg, 'uSubjDepthLoaded'),
    uCamShift: gl.getUniformLocation(subjProg, 'uCamShift'),
    uFisheyeLens: gl.getUniformLocation(subjProg, 'uFisheyeLens'),
    uSensorHalf: gl.getUniformLocation(subjProg, 'uSensorHalf'),
    uInvDepthMax: gl.getUniformLocation(subjProg, 'uInvDepthMax'),
    uSubjCrop: gl.getUniformLocation(subjProg, 'uSubjCrop'),
    uNumPoses: gl.getUniformLocation(subjProg, 'uNumPoses'),
    uPose: gl.getUniformLocation(subjProg, 'uPose'),
    uStepUvOffset: gl.getUniformLocation(subjProg, 'uStepUvOffset'),
    uSubjScale: gl.getUniformLocation(subjProg, 'uSubjScale'),
    uSubjAnchorUv: gl.getUniformLocation(subjProg, 'uSubjAnchorUv'),
    uSubjFlipX: gl.getUniformLocation(subjProg, 'uSubjFlipX'),
    uSubjHop: gl.getUniformLocation(subjProg, 'uSubjHop'),
    uSubjTilt: gl.getUniformLocation(subjProg, 'uSubjTilt'),
    uRoomAspect: gl.getUniformLocation(subjProg, 'uRoomAspect'),
  };

  const objProg = createProgram(gl, FLOOR_OBJ_VS_SRC, FLOOR_OBJ_FS_SRC);
  const objMesh = createSharedGridVao(
    gl,
    ROOM_SCENE_CONFIG.subdivisionsX,
    ROOM_SCENE_CONFIG.subdivisionsY,
    gl.getAttribLocation(objProg, 'aGridUv')
  );
  const objUniforms = {
    uObjPos: gl.getUniformLocation(objProg, 'uObjPos'),
    uObjRight: gl.getUniformLocation(objProg, 'uObjRight'),
    uObjUp: gl.getUniformLocation(objProg, 'uObjUp'),
    uObjNormal: gl.getUniformLocation(objProg, 'uObjNormal'),
    uHalfSize: gl.getUniformLocation(objProg, 'uHalfSize'),
    uHoverLift: gl.getUniformLocation(objProg, 'uHoverLift'),
    uArcParams: gl.getUniformLocation(objProg, 'uArcParams'),
    uArcFlipV: gl.getUniformLocation(objProg, 'uArcFlipV'),
    uArcAspect: gl.getUniformLocation(objProg, 'uArcAspect'),
    uCardBg: gl.getUniformLocation(objProg, 'uCardBg'),
    uCamPos: gl.getUniformLocation(objProg, 'uCamPos'),
    uCamRight: gl.getUniformLocation(objProg, 'uCamRight'),
    uCamUp: gl.getUniformLocation(objProg, 'uCamUp'),
    uCamForward: gl.getUniformLocation(objProg, 'uCamForward'),
    uCoverScale: gl.getUniformLocation(objProg, 'uCoverScale'),
    uFisheyeLens: gl.getUniformLocation(objProg, 'uFisheyeLens'),
    uSensorHalf: gl.getUniformLocation(objProg, 'uSensorHalf'),
    uCamCenter: gl.getUniformLocation(objProg, 'uCamCenter'),
    uCamAnchor: gl.getUniformLocation(objProg, 'uCamAnchor'),
    uCamZoom: gl.getUniformLocation(objProg, 'uCamZoom'),
    uFlatten: gl.getUniformLocation(objProg, 'uFlatten'),
    uFavTex: gl.getUniformLocation(objProg, 'uFavTex'),
    uHover: gl.getUniformLocation(objProg, 'uHover'),
    uAlpha: gl.getUniformLocation(objProg, 'uAlpha'),
    uFavLoaded: gl.getUniformLocation(objProg, 'uFavLoaded'),
  };

  const anisoExt =
    gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('MOZ_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = anisoExt
    ? Math.min(16, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT))
    : 1;

  let needsRender = true;

  // Load rendered red-carpet fisheye room image & matching Cycles inverse-depth map
  // (plus dedicated 960x1920 portrait Cycles room with "choi. kim" corner walls for mobile)
  const roomTex = createSolidTexture(gl, 235, 229, 216);
  let roomLoaded = 0;
  let roomLoadedTarget = 0;
  let desktopRoomRequested = false;

  const depthTex = createSolidTexture(gl, 88, 88, 88);
  let depthLoaded = 0;
  let depthLoadedTarget = 0;

  const portraitRoomTex = createSolidTexture(gl, 235, 229, 216);
  let portraitRoomLoaded = 0;
  let portraitRoomLoadedTarget = 0;
  let portraitRoomRequested = false;

  const portraitDepthTex = createSolidTexture(gl, 88, 88, 88);
  let portraitDepthLoaded = 0;
  let portraitDepthLoadedTarget = 0;

  function ensureDesktopRoomLoaded() {
    if (desktopRoomRequested) return;
    desktopRoomRequested = true;
    const roomImg = new Image();
    roomImg.decoding = 'async';
    roomImg.onload = () => {
      uploadImageTexture(gl, roomTex, roomImg, anisoExt, maxAniso);
      roomLoadedTarget = 1;
      needsRender = true;
    };
    roomImg.src = ROOM_SCENE_CONFIG.imageSrc;

    const depthImg = new Image();
    depthImg.decoding = 'async';
    depthImg.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, depthImg);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      depthLoadedTarget = 1;
      needsRender = true;
    };
    depthImg.src = ROOM_SCENE_CONFIG.depthSrc;
  }

  function ensurePortraitRoomLoaded() {
    if (portraitRoomRequested) return;
    portraitRoomRequested = true;
    const pRoomImg = new Image();
    pRoomImg.decoding = 'async';
    pRoomImg.onload = () => {
      uploadImageTexture(gl, portraitRoomTex, pRoomImg, anisoExt, maxAniso);
      portraitRoomLoadedTarget = 1;
      needsRender = true;
    };
    pRoomImg.src = ROOM_SCENE_CONFIG.portraitImageSrc;

    const pDepthImg = new Image();
    pDepthImg.decoding = 'async';
    pDepthImg.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, portraitDepthTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pDepthImg);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      portraitDepthLoadedTarget = 1;
      needsRender = true;
    };
    pDepthImg.src = ROOM_SCENE_CONFIG.portraitDepthSrc;
  }

  if (layout.isPortrait) {
    ensurePortraitRoomLoaded();
  } else {
    ensureDesktopRoomLoaded();
  }

  // Load Layer 2 (William transparent RGBA cutout + NEAREST-filtered crisp 1920x1080 inverse-depth)
  const subjTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, subjTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let subjLoaded = 0;
  let subjLoadedTarget = 0;

  const subjImg = new Image();
  subjImg.decoding = 'async';
  subjImg.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, subjTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, subjImg);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    subjLoadedTarget = 1;
    needsRender = true;
  };
  subjImg.src = ROOM_SCENE_CONFIG.subjectPosesSrc;

  const subjDepthTex = createSolidTexture(gl, 0, 0, 0);
  let subjDepthLoaded = 0;
  let subjDepthLoadedTarget = 0;

  const subjDepthImg = new Image();
  subjDepthImg.decoding = 'async';
  subjDepthImg.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, subjDepthTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, subjDepthImg);
    // NEAREST avoids synthetic depth-cliff ramps between William's hair and empty alpha!
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    subjDepthLoadedTarget = 1;
    needsRender = true;
  };
  subjDepthImg.src = ROOM_SCENE_CONFIG.subjectPosesDepthSrc;

  function createEmptyRgbaTex() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  // Load 3 separate complete floor book cutouts & 3D Cycles 6-frame animated plants lazily per viewport mode
  // so mobile never wastes bandwidth downloading desktop props (and desktop never downloads portrait props)!
  function makeBookEntries(specs) {
    return specs.map((spec) => ({
      ...spec,
      tex: createEmptyRgbaTex(),
      loaded: 0,
      loadedTarget: 0,
      requested: false,
      active: false,
      waitDelay: 0,
      t: 0,
      hop: 0,
      tilt: 0,
      dir: 1,
    }));
  }

  function makePlantEntries(specs) {
    return specs.map((spec) => ({
      ...spec,
      tex: createEmptyRgbaTex(),
      loaded: 0,
      loadedTarget: 0,
      requested: false,
      playing: false,
      t: 0,
      frameA: 0,
      frameB: 0,
      frameMix: 0,
      cooldown: 0,
    }));
  }

  function requestPropTexList(entries) {
    entries.forEach((entry) => {
      if (entry.requested) return;
      entry.requested = true;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, entry.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        entry.loadedTarget = 1;
        needsRender = true;
      };
      img.src = entry.src;
    });
  }

  const bookEntries = makeBookEntries(ROOM_PROPS.books);
  const plantEntries = makePlantEntries(ROOM_PROPS.plants);
  const portraitBookEntries = makeBookEntries(PORTRAIT_ROOM_PROPS.books);
  const portraitPlantEntries = makePlantEntries(PORTRAIT_ROOM_PROPS.plants);

  function ensureActivePropsLoaded() {
    if (layout.isPortrait) {
      requestPropTexList(portraitBookEntries);
      requestPropTexList(portraitPlantEntries);
    } else {
      requestPropTexList(bookEntries);
      requestPropTexList(plantEntries);
    }
  }
  ensureActivePropsLoaded();

  // Load 15 crisp 512x512 floor icon textures (respecting Markdown frontmatter `favicon`, `favBg`, `favPad`)
  const tileEntries = resolvedProjects.map((project, index) => ({
    index,
    project,
    tile: layout.tiles[index],
    favTex: createSolidTexture(gl, 245, 241, 232),
    favLoaded: 0,
    favLoadedTarget: 0,
    hoverAmt: 0,
  }));

  const monogramEntries = [];
  function loadEntryFavicon(entry, deferMonogram = false) {
    const proj = entry.project;
    if (proj.favicon) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const prepared = prepareFaviconImageCanvas(img, proj.favBg, proj.favPad);
        uploadImageTexture(gl, entry.favTex, prepared, anisoExt, maxAniso);
        entry.favLoadedTarget = 1;
        needsRender = true;
      };
      img.onerror = () => {
        const fallback = renderMonogramFaviconCanvas(proj);
        uploadImageTexture(gl, entry.favTex, fallback, anisoExt, maxAniso);
        entry.favLoadedTarget = 1;
        needsRender = true;
      };
      img.src = proj.favicon;
    } else if (deferMonogram) {
      monogramEntries.push(entry);
    } else {
      const c = renderMonogramFaviconCanvas(proj);
      uploadImageTexture(gl, entry.favTex, c, anisoExt, maxAniso);
      entry.favLoadedTarget = 1;
      needsRender = true;
    }
  }

  tileEntries.forEach((entry) => loadEntryFavicon(entry, true));

  function paintAllMonograms() {
    monogramEntries.forEach((entry) => {
      if (entry.project.favicon) return;
      const c = renderMonogramFaviconCanvas(entry.project);
      uploadImageTexture(gl, entry.favTex, c, anisoExt, maxAniso);
      entry.favLoadedTarget = 1;
    });
    needsRender = true;
  }

  Promise.race([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    new Promise((r) => setTimeout(r, 900)),
  ]).then(paintAllMonograms);

  // Over HTTP, also check live `content/projects/<slug>.md` frontmatter so edits to
  // `favicon`, `image`, `title`, etc. take effect immediately on refresh without rebuilding.
  if (window.location.protocol !== 'file:') {
    tileEntries.forEach((entry) => {
      const baseProj = PROJECTS[entry.index];
      fetch(`content/projects/${encodeURIComponent(baseProj.slug)}.md`, { cache: 'no-cache' })
        .then((res) => (res.ok ? res.text() : null))
        .then((raw) => {
          if (!raw) return;
          const { meta } = parseFrontmatter(raw);
          const updated = mergeProjectMeta(baseProj, meta);
          const prev = entry.project;
          const favChanged =
            updated.favicon !== prev.favicon ||
            updated.favBg !== prev.favBg ||
            updated.favPad !== prev.favPad ||
            updated.monogram !== prev.monogram ||
            updated.favInk !== prev.favInk;
          entry.project = updated;
          resolvedProjects[entry.index] = updated;
          if (entry.tile) entry.tile.project = updated;
          if (navLinks[entry.index]) navLinks[entry.index].textContent = updated.title;
          if (favChanged) {
            loadEntryFavicon(entry, false);
          }
          if (updated.image !== prev.image) {
            warmPreviewImage(updated);
            if (previewSlug === updated.slug) {
              previewSlug = null;
              syncPreviewCard();
            }
          }
        })
        .catch(() => {});
    });
  }

  const preloadedPreviews = new Set();
  function warmPreviewImage(proj) {
    if (!proj?.image || preloadedPreviews.has(proj.image)) return;
    preloadedPreviews.add(proj.image);
    const img = new Image();
    img.decoding = 'async';
    img.src = proj.image;
  }
  const idlePreload = () => {
    resolvedProjects.forEach(warmPreviewImage);
    if (ROOM_PROPS.wallArtLink) warmPreviewImage(ROOM_PROPS.wallArtLink);
  };
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(idlePreload, { timeout: 1200 });
  } else {
    setTimeout(idlePreload, 350);
  }

  // ---------- Locked 3D Depth Parallax, Zoom & Preview State ----------

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener('change', (e) => {
    reducedMotion = e.matches;
    if (reducedMotion) {
      targetMouseX = 0;
      targetMouseY = 0;
      camShiftX = 0;
      camShiftY = 0;
    }
    needsRender = true;
  });

  // Normalized pointer [-1, +1] driving smooth 3D camera shift in Blender world units
  let targetMouseX = 0;
  let targetMouseY = 0;
  let camShiftX = 0;
  let camShiftY = 0;

  function getActiveCamera() {
    return layout.camera || (layout.isPortrait ? PORTRAIT_BLENDER_CAMERA : BLENDER_CAMERA);
  }

  function getActiveSceneAspect() {
    return layout.sceneAspect || (layout.isPortrait ? ROOM_SCENE_CONFIG.portraitSceneAspect : ROOM_SCENE_CONFIG.sceneAspect);
  }

  function getLiveCamPos(sx = camShiftX, sy = camShiftY) {
    const cam = getActiveCamera();
    const loc = cam.loc;
    const r = cam.right;
    const u = cam.up;
    return [
      loc[0] + r[0] * sx + u[0] * sy,
      loc[1] + r[1] * sx + u[1] * sy,
      loc[2] + r[2] * sx + u[2] * sy,
    ];
  }

  let camCenterX = 0;
  let camCenterY = 0;
  let camAnchorX = 0;
  let camAnchorY = 0;
  let camZoom = 1.0;
  let objFlatten = 0.0;

  let pointerClientX = cssWidth * 0.5;
  let pointerClientY = cssHeight * 0.5;
  let pointerOnCanvas = false;
  let hoveredIndex = -1;
  let keyboardFocusIndex = -1;
  let touchSelectedIndex = -1;

  let previewVisible = false;
  let previewSlug = null;
  let previewX = 0;
  let previewY = 0;
  let previewTargetX = 0;
  let previewTargetY = 0;

  let zoomState = null;
  let lastZoomedSlug = null;

  function updateLayout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssWidth = canvas.clientWidth || window.innerWidth;
    cssHeight = canvas.clientHeight || window.innerHeight;
    aspect = cssWidth / Math.max(1, cssHeight);

    const bufW = Math.max(1, Math.round(cssWidth * dpr));
    const bufH = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    gl.viewport(0, 0, bufW, bufH);

    layout = buildFloorObjectsLayout(resolvedProjects, aspect, ROOM_SCENE_CONFIG, BLENDER_CAMERA);
    if (layout.isPortrait) {
      ensurePortraitRoomLoaded();
    } else {
      ensureDesktopRoomLoaded();
    }
    ensureActivePropsLoaded();
    for (let i = 0; i < tileEntries.length; i++) {
      tileEntries[i].tile = layout.tiles[i] || null;
    }
    needsRender = true;
  }

  updateLayout();
  window.addEventListener('resize', updateLayout, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(updateLayout).observe(canvas);
  }

  function consumeNavTransition() {
    try {
      const raw = sessionStorage.getItem('choikim:navTransition');
      if (!raw) return null;
      sessionStorage.removeItem('choikim:navTransition');
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function computeFullTileZoom(tile) {
    const cam = getActiveCamera();
    const angHalf = tile.halfSize / Math.max(10, tile.restDist);
    const mmHalf = cam.fisheyeLens * angHalf;
    const ndcHalfY = mmHalf / (cam.sensorHalfH * layout.scaleY);
    return clamp(1.36 / Math.max(0.035, ndcHalfY), 8.5, 21.0);
  }

  function resetZoomState() {
    zoomState = null;
    camCenterX = 0;
    camCenterY = 0;
    camAnchorX = 0;
    camAnchorY = 0;
    camZoom = 1.0;
    objFlatten = 0.0;
    if (zoomVeil) {
      zoomVeil.style.setProperty('--veil-opacity', '0');
      zoomVeil.dataset.active = 'false';
    }
    needsRender = true;
  }

  function startZoomOutFromSlug(slug) {
    if (reducedMotion || !slug) {
      resetZoomState();
      return;
    }
    const idx = tileEntries.findIndex((e) => e.project.slug === slug);
    if (idx < 0 || !tileEntries[idx]?.tile) {
      resetZoomState();
      return;
    }
    const entry = tileEntries[idx];
    const tx = entry.tile.restNdcX;
    const ty = entry.tile.restNdcY;
    const startZoom = computeFullTileZoom(entry.tile);

    camCenterX = tx;
    camCenterY = ty;
    camAnchorX = 0;
    camAnchorY = 0;
    camZoom = startZoom;
    objFlatten = 1.0;

    zoomState = {
      dir: 'out',
      index: idx,
      startTime: null,
      duration: 520,
      targetX: tx,
      targetY: ty,
      startZoom,
      endZoom: 1.0,
    };

    entry.hoverAmt = 1;
    hoveredIndex = -1;
    touchSelectedIndex = -1;
    if (previewEl) {
      previewVisible = false;
      previewEl.dataset.visible = 'false';
      previewEl.dataset.touch = 'false';
    }
    if (zoomVeil) {
      zoomVeil.style.setProperty('--veil-opacity', '1');
      zoomVeil.dataset.active = 'true';
    }
    needsRender = true;
  }

  const initialNav = consumeNavTransition();
  if (initialNav && initialNav.type === 'zoom-out' && initialNav.slug) {
    startZoomOutFromSlug(initialNav.slug);
  }

  window.addEventListener('pageshow', (e) => {
    aboutNavigating = false;
    if (zoomVeil) zoomVeil.style.transition = '';
    const nav = consumeNavTransition();
    if (nav && nav.type === 'zoom-out' && nav.slug) {
      startZoomOutFromSlug(nav.slug);
    } else if (e.persisted && lastZoomedSlug) {
      const slug = lastZoomedSlug;
      lastZoomedSlug = null;
      startZoomOutFromSlug(slug);
    } else if (e.persisted) {
      resetZoomState();
    }
    syncClickMeArc();
  });

  function startZoomTransition(index, openInNewTab = false) {
    const entry = tileEntries[index];
    if (!entry) return;
    const slugEnc = encodeURIComponent(entry.project.slug);
    const href = `project.html?p=${slugEnc}#${slugEnc}`;

    if (openInNewTab) {
      window.open(href, '_blank', 'noopener');
      return;
    }

    try {
      sessionStorage.setItem('choikim:lastProjectSlug', entry.project.slug);
      sessionStorage.removeItem('choikim:backTo');
    } catch {
      // Ignore storage access restrictions.
    }

    if (reducedMotion) {
      try {
        sessionStorage.setItem(
          'choikim:navTransition',
          JSON.stringify({ type: 'zoom-in', slug: entry.project.slug })
        );
      } catch {
        // Ignore storage access restrictions.
      }
      window.location.href = href;
      return;
    }

    if (zoomState) return;

    if (previewEl) {
      previewVisible = false;
      previewEl.dataset.visible = 'false';
      previewEl.dataset.touch = 'false';
    }
    canvas.style.cursor = 'default';

    lastZoomedSlug = entry.project.slug;
    const liveCam = getLiveCamPos();
    const [curNdcX, curNdcY] = projectRoomPointToNdc(
      entry.tile.pos,
      liveCam,
      layout.scaleX,
      layout.scaleY,
      getActiveCamera()
    );
    const endZoom = computeFullTileZoom(entry.tile);

    zoomState = {
      dir: 'in',
      index,
      slug: entry.project.slug,
      href,
      startTime: null,
      duration: 460,
      startX: curNdcX,
      startY: curNdcY,
      targetX: entry.tile.restNdcX,
      targetY: entry.tile.restNdcY,
      startShiftX: camShiftX,
      startShiftY: camShiftY,
      startZoom: 1.0,
      endZoom,
      navigated: false,
    };

    camCenterX = curNdcX;
    camCenterY = curNdcY;
    camAnchorX = curNdcX;
    camAnchorY = curNdcY;

    if (zoomVeil) {
      zoomVeil.dataset.active = 'true';
    }
    needsRender = true;
  }

  // ---------- Floating Cursor-Adjacent Preview ----------

  function activeIndex() {
    if (zoomState) return zoomState.index;
    if (keyboardFocusIndex >= 0) return keyboardFocusIndex;
    if (hoveredIndex >= 0) return hoveredIndex;
    return touchSelectedIndex;
  }

  function computePreviewAnchor(anchorX, anchorY, centerHoriz = false) {
    if (!previewEl) return [anchorX, anchorY];
    const cardW = previewEl.offsetWidth || 340;
    const cardH = previewEl.offsetHeight || Math.round(cardW * 0.75 + 36);
    const margin = 16;
    const offsetX = 24;

    let x;
    if (centerHoriz) {
      x = clamp(anchorX - cardW * 0.5, margin, Math.max(margin, cssWidth - cardW - margin));
    } else if (anchorX + offsetX + cardW <= cssWidth - margin) {
      x = anchorX + offsetX;
    } else {
      x = Math.max(margin, anchorX - offsetX - cardW);
    }

    const y = clamp(anchorY - cardH * 0.42, margin, Math.max(margin, cssHeight - cardH - margin));
    return [x, y];
  }

  function setPreviewPosImmediate(x, y) {
    previewX = x;
    previewY = y;
    previewTargetX = x;
    previewTargetY = y;
    if (previewEl) {
      previewEl.style.setProperty('--px', `${Math.round(x)}px`);
      previewEl.style.setProperty('--py', `${Math.round(y)}px`);
    }
  }

  function syncPreviewCard() {
    if (!previewEl || !previewImg || !previewFrame || !previewTitle) return;
    if (zoomState) {
      previewVisible = false;
      previewEl.dataset.visible = 'false';
      previewEl.dataset.touch = 'false';
      return;
    }

    const idx = activeIndex();
    if (idx < 0) {
      if (hoveredWallArt && ROOM_PROPS.wallArtLink) {
        const wa = ROOM_PROPS.wallArtLink;
        warmPreviewImage(wa);
        if (previewSlug !== '__wallpapers__') {
          previewSlug = '__wallpapers__';
          previewFrame.style.setProperty('--card-bg', wa.cardBg || '#0e0e0e');
          previewFrame.style.setProperty('--card-fit', wa.fit || 'cover');
          previewImg.src = wa.image;
          previewImg.alt = wa.alt;
          previewTitle.textContent = `${wa.title} — ${wa.displayUrl}`;
        }
        previewEl.dataset.touch = 'false';
        const [tx, ty] = computePreviewAnchor(pointerClientX, pointerClientY, false);
        if (!previewVisible) {
          setPreviewPosImmediate(tx, ty);
          previewVisible = true;
          previewEl.dataset.visible = 'true';
        } else {
          previewTargetX = tx;
          previewTargetY = ty;
        }
        return;
      }
      previewVisible = false;
      previewEl.dataset.visible = 'false';
      previewEl.dataset.touch = 'false';
      return;
    }

    const proj = tileEntries[idx].project;
    warmPreviewImage(proj);

    if (previewSlug !== proj.slug) {
      previewSlug = proj.slug;
      previewFrame.style.setProperty('--card-bg', proj.cardBg || '#ffffff');
      previewFrame.style.setProperty('--card-fit', proj.fit || 'cover');
      previewImg.src = proj.image;
      previewImg.alt = proj.alt;
      previewTitle.textContent = proj.title;
    }

    const isTouchPreview = touchSelectedIndex >= 0 && hoveredIndex < 0 && keyboardFocusIndex < 0;
    previewEl.dataset.touch = isTouchPreview ? 'true' : 'false';

    let tx, ty;
    if (keyboardFocusIndex >= 0) {
      const tile = tileEntries[idx].tile;
      const px = (tile.restNdcX * 0.5 + 0.5) * cssWidth;
      const py = (0.5 - tile.restNdcY * 0.5) * cssHeight;
      [tx, ty] = computePreviewAnchor(px, py, false);
    } else if (isTouchPreview) {
      [tx, ty] = computePreviewAnchor(pointerClientX, pointerClientY - 120, true);
    } else {
      [tx, ty] = computePreviewAnchor(pointerClientX, pointerClientY, false);
    }

    if (!previewVisible) {
      setPreviewPosImmediate(tx, ty);
      previewVisible = true;
      previewEl.dataset.visible = 'true';
    } else {
      previewTargetX = tx;
      previewTargetY = ty;
    }
  }

  if (previewEl) {
    previewEl.addEventListener('click', () => {
      if (touchSelectedIndex >= 0) {
        startZoomTransition(touchSelectedIndex, false);
      }
    });
  }

  // ---------- Exact 3D Equisolid Ray-to-Floor-Tile Hit Picking ----------

  function pickTile(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;

    const rayDir = unprojectNdcToRoomRay(ndcX, ndcY, layout.scaleX, layout.scaleY, getActiveCamera());
    if (!rayDir) return -1;

    const camPos = getLiveCamPos();
    let bestIdx = -1;
    let bestT = Infinity;

    for (let i = 0; i < tileEntries.length; i++) {
      const entry = tileEntries[i];
      const { tile } = entry;
      if (!tile) continue;
      const lift = entry.hoverAmt * 0.65;
      const center = [tile.pos[0], tile.pos[1], tile.pos[2] + lift];

      const denom = vDot(rayDir, tile.normal);
      if (Math.abs(denom) < 1e-5) continue;

      const t = vDot(vSub(center, camPos), tile.normal) / denom;
      if (t <= 0 || t >= bestT) continue;

      const hit = [
        camPos[0] + rayDir[0] * t,
        camPos[1] + rayDir[1] * t,
        camPos[2] + rayDir[2] * t,
      ];

      // Exact polar annular-sector hit-testing for curved arc-trapezoid tiles!
      if (tile.arc) {
        const r = Math.hypot(hit[0], hit[1]);
        const padR = 0.22 + entry.hoverAmt * 0.14;
        if (r >= tile.arc.rInner - padR && r <= tile.arc.rOuter + padR) {
          let angDiff = Math.atan2(hit[1], hit[0]) - tile.arc.thMid;
          while (angDiff > Math.PI) angDiff -= Math.PI * 2;
          while (angDiff < -Math.PI) angDiff += Math.PI * 2;
          if (Math.abs(angDiff) <= tile.arc.halfSpan * 1.05) {
            bestT = t;
            bestIdx = i;
          }
        }
        continue;
      }

      const d = vSub(hit, center);
      const u = vDot(d, tile.rightAxis);
      const v = vDot(d, tile.upAxis);

      const hLim = tile.halfSize * (1.0 + entry.hoverAmt * 0.08) * 1.06;
      if (Math.abs(u) <= hLim && Math.abs(v) <= hLim) {
        bestT = t;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  // ---------- Reactive 3D Room Props (Staggered Individual Books + Real 3D Plants + Wall Art + Desk Glow + Subtle Carpet Shuffle) ----------

  let booksCooldown = 0;
  let booksFlipDir = 1;
  let deskLampGlow = 0;
  let deskLampHover = false;
  let dresserLampGlow = 0;
  let dresserLampHover = false;
  let nightLampGlow = 0;
  let nightLampHover = false;
  let laptopGlow = 0;
  let laptopHover = false;
  let hoveredPropId = null;
  let hoveredWallArt = null;
  let wallHighlightAmt = 0;
  let wallHighlightSpot = [0.125, 0.100, 0.055, 0.092];

  // Subtle occasional carpet-shuffling / stance-readjustment state (4 solid Cycles 3D poses)
  const SUBJ_POSE_COUNT = ROOM_SCENE_CONFIG.subjectPoseCount || 4;
  // Exact Cycles pose centroids in room UV so the physical weight-shift step aligns cleanly with zero ghosting
  const SUBJ_POSE_CENTROIDS = [
    [0.4865, 0.5634],
    [0.4673, 0.5802],
    [0.5070, 0.5530],
    [0.4829, 0.5876],
  ];
  // Exact Cycles hair-crown UV & head depth for each pose so the curved "click me" arc locks onto William's head
  const SUBJ_HEAD_CROWNS = [
    [0.4845, 0.4281, 9.00],
    [0.4602, 0.4466, 8.90],
    [0.5097, 0.4133, 9.11],
    [0.4792, 0.4559, 8.81],
  ];
  let subjPoseFrom = 0;
  let subjPoseTo = 0;
  let subjActivePose = 0;
  let subjStepOffX = 0;
  let subjStepOffY = 0;
  let subjShuffling = false;
  let subjShuffleT = 0;
  const SUBJ_SHUFFLE_DUR = 0.28;
  let shuffleTimerId = null;
  let subjectHovered = false;
  let arcElemHovered = false;
  let aboutNavigating = false;

  // Cute mobile/portrait chibi roaming state: mini William scampers around the red rug!
  const CHIBI_SCALE = 0.40;
  const PORTRAIT_RUG = ROOM_SCENE_CONFIG.portraitRugUv || { cx: 0.5253, cy: 0.654, rx: 0.205, ry: 0.068 };
  let chibiUvX = PORTRAIT_RUG.cx;
  let chibiUvY = PORTRAIT_RUG.cy;
  let chibiTargetU = PORTRAIT_RUG.cx;
  let chibiTargetV = PORTRAIT_RUG.cy;
  let chibiVelU = 0;
  let chibiVelV = 0;
  let chibiFlipX = 1.0;
  let chibiHop = 0.0;
  let chibiTilt = 0.0;
  let chibiRunPhase = 0.0;
  let chibiPoseTimer = 0.0;
  let chibiPauseTimer = 0.45;
  let chibiInitialized = false;

  function getTileRoomUvs() {
    const out = [];
    const cam = getActiveCamera();
    for (let i = 0; i < tileEntries.length; i++) {
      const t = tileEntries[i].tile;
      if (!t) continue;
      const [nx, ny] = projectRoomPointToNdc(t.pos, cam.loc, layout.scaleX, layout.scaleY, cam);
      const u = 0.5 + nx * layout.scaleX * 0.5;
      const v = 0.5 - ny * layout.scaleY * 0.5;
      out.push([u, v]);
    }
    return out;
  }

  function pickChibiWaypoint() {
    const tileUvs = getTileRoomUvs();
    const aspectK = getActiveSceneAspect();
    // Sample candidate points inside the visible red circular rug and prefer open spots clear of icons!
    let bestU = PORTRAIT_RUG.cx;
    let bestV = PORTRAIT_RUG.cy;
    let bestScore = -1e9;

    const maxVisU = Math.min(PORTRAIT_RUG.rx, layout.scaleX * 0.42);
    const maxVisV = Math.min(PORTRAIT_RUG.ry, layout.scaleY * 0.42);

    for (let k = 0; k < 28; k++) {
      const a = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random());
      const u = PORTRAIT_RUG.cx + Math.cos(a) * rad * maxVisU;
      const v = PORTRAIT_RUG.cy + Math.sin(a) * rad * maxVisV;
      const ru = (u - PORTRAIT_RUG.cx) / PORTRAIT_RUG.rx;
      const rv = (v - PORTRAIT_RUG.cy) / PORTRAIT_RUG.ry;
      if (ru * ru + rv * rv > 0.92) continue;

      let minIconD = 99;
      for (let i = 0; i < tileUvs.length; i++) {
        const du = (u - tileUvs[i][0]) * aspectK;
        const dv = v - tileUvs[i][1];
        const d = Math.hypot(du, dv);
        if (d < minIconD) minIconD = d;
      }
      const travelD = Math.hypot((u - chibiUvX) * aspectK, v - chibiUvY);
      if (travelD < 0.045) continue;
      const score = Math.min(minIconD, 0.14) * 3.0 + Math.min(travelD, 0.18) * 0.8 + Math.random() * 0.03;
      if (score > bestScore) {
        bestScore = score;
        bestU = u;
        bestV = v;
      }
    }
    chibiTargetU = bestU;
    chibiTargetV = bestV;
  }

  function roomUvAtDistToScreenPx(u, v, dist) {
    const imgNdcX = (u - 0.5) * 2.0;
    const imgNdcY = (0.5 - v) * 2.0;
    const xMm = imgNdcX * BLENDER_CAMERA.sensorHalfW;
    const yMm = imgNdcY * BLENDER_CAMERA.sensorHalfH;
    const rMm = Math.hypot(xMm, yMm);
    const sinHalf = Math.min(0.999, rMm / (2.0 * BLENDER_CAMERA.fisheyeLens));
    const theta = 2.0 * Math.asin(sinHalf);
    const dx = rMm > 1e-5 ? xMm / rMm : 0;
    const dy = rMm > 1e-5 ? yMm / rMm : 0;
    const ox = Math.sin(theta) * dx * dist;
    const oy = Math.sin(theta) * dy * dist;
    const oz = Math.cos(theta) * dist;

    // Project from the live shifted camera (matches SUBJECT_FS_SRC exact 3D head parallax!)
    const sx = camShiftX * subjDepthLoaded;
    const sy = camShiftY * subjDepthLoaded;
    const rx = ox - sx;
    const ry = oy - sy;
    const rz = oz;
    const rxy = Math.hypot(rx, ry);
    const rTh = Math.atan2(rxy, Math.max(0.05, rz));
    const rOutMm = 2.0 * BLENDER_CAMERA.fisheyeLens * Math.sin(rTh * 0.5);
    const rdx = rxy > 1e-5 ? rx / rxy : 0;
    const rdy = rxy > 1e-5 ? ry / rxy : 0;

    const viewNdcX = ((rOutMm * rdx) / BLENDER_CAMERA.sensorHalfW) / layout.scaleX;
    const viewNdcY = ((rOutMm * rdy) / BLENDER_CAMERA.sensorHalfH) / layout.scaleY;
    const screenNdcX = camAnchorX + (viewNdcX - camCenterX) * camZoom;
    const screenNdcY = camAnchorY + (viewNdcY - camCenterY) * camZoom;
    return [
      (screenNdcX * 0.5 + 0.5) * cssWidth,
      (0.5 - screenNdcY * 0.5) * cssHeight,
    ];
  }

  function syncClickMeArc() {
    if (!clickArcEl) return;
    // Always keep z-sorting clean: hide "click me" whenever an icon is zooming or
    // a touch preview / lifted tile is active near chibi William's head!
    const activeIdx = activeIndex();
    const hide = Boolean(
      zoomState ||
      aboutNavigating ||
      subjLoaded < 0.35 ||
      (layout.isPortrait && touchSelectedIndex >= 0)
    );
    clickArcEl.dataset.ready = subjLoaded >= 0.35 ? 'true' : 'false';
    clickArcEl.dataset.hidden = hide ? 'true' : 'false';
    clickArcEl.dataset.hovered = subjectHovered || arcElemHovered ? 'true' : 'false';
    if (hide) return;

    const sceneUnit = cssHeight / Math.max(0.45, layout.scaleY);
    if (layout.isPortrait) {
      // Track mini chibi William's roaming head across the rug!
      const headU = chibiUvX;
      const headV = chibiUvY - 0.136 * CHIBI_SCALE - chibiHop;
      const imgNdcX = (headU - 0.5) * 2.0;
      const imgNdcY = (0.5 - headV) * 2.0;
      const screenNdcX = camAnchorX + (imgNdcX / layout.scaleX - camCenterX) * camZoom;
      const screenNdcY = camAnchorY + (imgNdcY / layout.scaleY - camCenterY) * camZoom;
      const px = (screenNdcX * 0.5 + 0.5) * cssWidth;
      const py = (0.5 - screenNdcY * 0.5) * cssHeight;
      const arcW = clamp(sceneUnit * 0.105, 76, 108);
      // If a hovered/lifted tile is directly overlapping "click me", hide "click me" cleanly
      if (activeIdx >= 0 && tileEntries[activeIdx]?.tile && tileEntries[activeIdx]?.hoverAmt > 0.15) {
        const at = tileEntries[activeIdx].tile;
        const ax = (at.restNdcX * 0.5 + 0.5) * cssWidth;
        const ay = (0.5 - at.restNdcY * 0.5) * cssHeight;
        if (Math.hypot(ax - px, ay - py) < arcW * 0.85) {
          clickArcEl.dataset.hidden = 'true';
          return;
        }
      }
      clickArcEl.style.setProperty('--arc-w', `${arcW.toFixed(1)}px`);
      clickArcEl.style.setProperty('--arc-x', `${px.toFixed(1)}px`);
      clickArcEl.style.setProperty('--arc-y', `${py.toFixed(1)}px`);
      clickArcEl.style.setProperty('--arc-rot', `${(chibiTilt * 45).toFixed(1)}deg`);
      return;
    }

    const crown = SUBJ_HEAD_CROWNS[subjActivePose] || SUBJ_HEAD_CROWNS[0];
    const liveCrownU = crown[0] + subjStepOffX;
    const liveCrownV = crown[1] + subjStepOffY;
    const [px, py] = roomUvAtDistToScreenPx(liveCrownU, liveCrownV, crown[2]);
    // Keep "click me" orbiting smoothly toward the rug center (opposite William's step)
    // so stepping left leans it right away from "audio" and stepping right leans it left!
    const centerBiasU = liveCrownU - 0.495;
    const orbitDeg = clamp(-centerBiasU * 760, -24, 24);
    const arcW = clamp(sceneUnit * 0.195, 118, 232);
    clickArcEl.style.setProperty('--arc-w', `${arcW.toFixed(1)}px`);
    clickArcEl.style.setProperty('--arc-x', `${px.toFixed(1)}px`);
    clickArcEl.style.setProperty('--arc-y', `${py.toFixed(1)}px`);
    clickArcEl.style.setProperty('--arc-rot', `${orbitDeg.toFixed(1)}deg`);
  }

  function openGalleryPage(newTab = false) {
    if (newTab) {
      window.open('projects.html', '_blank', 'noopener');
      return;
    }
    if (aboutNavigating || zoomState) return;
    aboutNavigating = true;
    if (reducedMotion) {
      window.location.href = 'projects.html';
      return;
    }
    if (clickArcEl) clickArcEl.dataset.hidden = 'true';
    if (mobileGallerySvg) mobileGallerySvg.dataset.hidden = 'true';
    if (zoomVeil) {
      zoomVeil.dataset.active = 'true';
      zoomVeil.style.transition = 'opacity 220ms ease';
      zoomVeil.style.setProperty('--veil-opacity', '1');
    }
    setTimeout(() => {
      window.location.href = 'projects.html';
    }, 220);
  }

  if (mobileGalleryLink) {
    mobileGalleryLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openGalleryPage(false);
    });
  }

  function syncMobileGalleryArc(liveCamPos) {
    if (!mobileGallerySvg || !mobileGalleryArcPath || !mobileGalleryHitPath) return;
    const ready = portraitRoomLoaded >= 0.35;
    const hide = Boolean(!layout.isPortrait || zoomState || aboutNavigating || !ready);
    mobileGallerySvg.dataset.ready = ready ? 'true' : 'false';
    mobileGallerySvg.dataset.hidden = hide ? 'true' : 'false';
    if (hide) return;

    mobileGallerySvg.setAttribute('viewBox', `0 0 ${cssWidth} ${cssHeight}`);
    const cam = getActiveCamera();
    // Curve smoothly right along the upper inner rim of the red circular rug (r = 7.65 inside r = 9.4)!
    // Screen-UP world angle on portrait camera is 126 deg (2.1991 rad).
    const upRad = (126 * Math.PI) / 180;
    const halfSpan = (58 * Math.PI) / 180;
    const rugR = 6.75;
    const pts = [];
    const steps = 16;
    for (let s = 0; s <= steps; s++) {
      // Sweep left-to-right visually (larger angle -> smaller angle along upper semicircle)
      const a = upRad + halfSpan - (2 * halfSpan * s) / steps;
      const [nx, ny] = projectRoomPointToNdc(
        [rugR * Math.cos(a), rugR * Math.sin(a), ROOM_SCENE_CONFIG.floorZ],
        liveCamPos,
        layout.scaleX,
        layout.scaleY,
        cam
      );
      pts.push([(nx * 0.5 + 0.5) * cssWidth, (0.5 - ny * 0.5) * cssHeight]);
    }
    const d = openPolylineSmoothPath(pts);
    mobileGalleryArcPath.setAttribute('d', d);
    mobileGalleryHitPath.setAttribute('d', d);
  }

  function openAboutPage(newTab = false) {
    if (newTab) {
      window.open('about.html', '_blank', 'noopener');
      return;
    }
    if (aboutNavigating || zoomState) return;
    aboutNavigating = true;
    try {
      sessionStorage.setItem('choikim:navTransition', JSON.stringify({ type: 'zoom-in', page: 'about' }));
    } catch {
      // Ignore storage restrictions.
    }
    if (reducedMotion) {
      window.location.href = 'about.html';
      return;
    }
    if (clickArcEl) clickArcEl.dataset.hidden = 'true';
    if (previewEl) {
      previewVisible = false;
      previewEl.dataset.visible = 'false';
    }
    if (zoomVeil) {
      zoomVeil.dataset.active = 'true';
      zoomVeil.style.transition = 'opacity 220ms ease';
      zoomVeil.style.setProperty('--veil-opacity', '1');
    }
    setTimeout(() => {
      window.location.href = 'about.html';
    }, 220);
  }

  if (clickArcEl) {
    clickArcEl.addEventListener('pointerenter', () => {
      arcElemHovered = true;
      syncClickMeArc();
    });
    clickArcEl.addEventListener('pointerleave', () => {
      arcElemHovered = false;
      syncClickMeArc();
    });
    clickArcEl.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openAboutPage(false);
    });
  }

  // ---------- Curved Inner-Rug Group Labels & Hand-Drawn Wavy White Arrows + Timelapse Modal & Mobile Notch ----------

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const groupSvgNodes = [];
  if (groupOutlinesSvg) {
    const defs = document.createElementNS(SVG_NS, 'defs');
    groupOutlinesSvg.appendChild(defs);

    PROJECT_GROUPS.forEach((grp) => {
      const arcId = `rug-label-arc-${grp.id}`;
      const arcPath = document.createElementNS(SVG_NS, 'path');
      arcPath.setAttribute('id', arcId);
      defs.appendChild(arcPath);

      const g = document.createElementNS(SVG_NS, 'g');
      const echo = document.createElementNS(SVG_NS, 'path');
      echo.setAttribute('class', 'group-arrow-echo');
      const main = document.createElementNS(SVG_NS, 'path');
      main.setAttribute('class', 'group-arrow-main');
      const head = document.createElementNS(SVG_NS, 'path');
      head.setAttribute('class', 'group-arrow-main');

      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('class', 'group-rug-label');
      const textPath = document.createElementNS(SVG_NS, 'textPath');
      textPath.setAttribute('href', `#${arcId}`);
      textPath.setAttribute('startOffset', '50%');
      textPath.setAttribute('text-anchor', 'middle');
      textPath.textContent = grp.label;
      text.appendChild(textPath);

      g.appendChild(echo);
      g.appendChild(main);
      g.appendChild(head);
      g.appendChild(text);
      groupOutlinesSvg.appendChild(g);
      groupSvgNodes.push({ grp, arcPath, main, echo, head });
    });
  }

  function openPolylineSmoothPath(pts) {
    const n = pts.length;
    if (n < 2) return '';
    if (n === 2) return `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`;
    let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(n - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }

  function syncGroupOutlines(liveCamPos) {
    if (!groupOutlinesSvg || !groupSvgNodes.length) return;
    // On portrait/mobile, icons sit in 3 clean parallel arcs above William (hide rug arrows/labels)
    const hide = Boolean(layout.isPortrait || zoomState || aboutNavigating || roomLoaded < 0.35);
    groupOutlinesSvg.dataset.ready = roomLoaded >= 0.35 ? 'true' : 'false';
    groupOutlinesSvg.dataset.hidden = hide ? 'true' : 'false';
    if (hide) return;

    const projFloor = (wx, wy) => {
      const [nx, ny] = projectRoomPointToNdc([wx, wy, ROOM_SCENE_CONFIG.floorZ], liveCamPos, layout.scaleX, layout.scaleY, BLENDER_CAMERA);
      return [(nx * 0.5 + 0.5) * cssWidth, (0.5 - ny * 0.5) * cssHeight];
    };

    for (let gIdx = 0; gIdx < groupSvgNodes.length; gIdx++) {
      const { grp, arcPath, main, echo, head } = groupSvgNodes[gIdx];
      let sumX = 0;
      let sumY = 0;
      let cnt = 0;
      for (let i = 0; i < tileEntries.length; i++) {
        if (tileEntries[i].project.group !== grp.id) continue;
        sumX += tileEntries[i].tile.pos[0];
        sumY += tileEntries[i].tile.pos[1];
        cnt++;
      }
      if (cnt === 0) continue;

      const cx = sumX / cnt;
      const cy = sumY / cnt;
      // Nudge "audio" slightly counter-clockwise away from top-center "click me"
      const theta = Math.atan2(cy, cx) + (grp.id === 'audio' ? 0.16 : 0);

      // 1) Curved inner-rug text arc at r = 7.65 (strictly inside the r = 9.4 red carpet rim!)
      const rugTextR = 7.65;
      const halfSpan = Math.max(0.28, Math.min(0.46, 0.14 + grp.label.length * 0.036));
      const arcPts = [];
      const steps = 12;
      for (let s = 0; s <= steps; s++) {
        const a = theta - halfSpan + (2 * halfSpan * s) / steps;
        arcPts.push(projFloor(rugTextR * Math.cos(a), rugTextR * Math.sin(a)));
      }
      // Guarantee left-to-right readable text orientation on every part of the rug circumference
      if (arcPts[0][0] > arcPts[arcPts.length - 1][0]) {
        arcPts.reverse();
      }
      arcPath.setAttribute('d', openPolylineSmoothPath(arcPts));

      // 2) Hand-drawn wavy white arrow pointing outward from just past the label toward the cluster!
      const pStart = projFloor(8.55 * Math.cos(theta), 8.55 * Math.sin(theta));
      const pEnd = projFloor(10.85 * Math.cos(theta), 10.85 * Math.sin(theta));
      const vx = pEnd[0] - pStart[0];
      const vy = pEnd[1] - pStart[1];
      const vLen = Math.hypot(vx, vy) || 1;
      const ux = vx / vLen;
      const uy = vy / vLen;
      const px = -uy;
      const py = ux;

      const waveAmp = clamp(vLen * 0.11, 3.0, 6.2);
      const wavePts = [];
      const echoPts = [];
      const wSteps = 8;
      for (let s = 0; s <= wSteps; s++) {
        const t = s / wSteps;
        const bx = pStart[0] + vx * t;
        const by = pStart[1] + vy * t;
        const env = Math.sin(Math.PI * t);
        const w1 = Math.sin(t * Math.PI * 2.1 + grp.seed) * waveAmp * env;
        const w2 = Math.sin(t * Math.PI * 2.4 + grp.seed + 1.3) * waveAmp * 1.18 * env;
        wavePts.push([bx + px * w1, by + py * w1]);
        echoPts.push([bx + px * w2, by + py * w2]);
      }
      main.setAttribute('d', openPolylineSmoothPath(wavePts));
      echo.setAttribute('d', openPolylineSmoothPath(echoPts));

      // Hand-sketched V arrowhead aligned to final tangent of the wavy shaft
      const tip = wavePts[wavePts.length - 1];
      const prev = wavePts[wavePts.length - 2];
      const tx = tip[0] - prev[0];
      const ty = tip[1] - prev[1];
      const tLen = Math.hypot(tx, ty) || 1;
      const tux = tx / tLen;
      const tuy = ty / tLen;
      const tpx = -tuy;
      const tpy = tux;
      const ah = clamp(vLen * 0.21, 6.5, 10.5);
      const aw = ah * 0.68;
      const wing1 = [tip[0] - tux * ah + tpx * aw, tip[1] - tuy * ah + tpy * aw];
      const wing2 = [tip[0] - tux * ah * 0.92 - tpx * aw * 1.05, tip[1] - tuy * ah * 0.92 - tpy * aw * 1.05];
      head.setAttribute(
        'd',
        `M ${wing1[0].toFixed(1)},${wing1[1].toFixed(1)} Q ${(tip[0] - tux * ah * 0.35 + tpx * aw * 0.25).toFixed(1)},${(tip[1] - tuy * ah * 0.35 + tpy * aw * 0.25).toFixed(1)} ${tip[0].toFixed(1)},${tip[1].toFixed(1)} Q ${(tip[0] - tux * ah * 0.35 - tpx * aw * 0.25).toFixed(1)},${(tip[1] - tuy * ah * 0.35 - tpy * aw * 0.25).toFixed(1)} ${wing2[0].toFixed(1)},${wing2[1].toFixed(1)}`
      );
    }
  }

  function isPointOnSubject(clientX, clientY) {
    if (layout.isPortrait) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
      const u = 0.5 + ndcX * layout.scaleX * 0.5;
      const v = 0.5 - ndcY * layout.scaleY * 0.5;
      return inEllipse([u, v], chibiUvX, chibiUvY - chibiHop, 0.11, 0.065);
    }
    const c = SUBJ_POSE_CENTROIDS[subjActivePose] || SUBJ_POSE_CENTROIDS[0];
    const uvHead = screenClientToRoomUvAtDist(clientX, clientY, 10.2);
    const uvBody = screenClientToRoomUvAtDist(clientX, clientY, 14.5);
    return (
      inEllipse(uvHead, c[0] + subjStepOffX, c[1] - 0.065 + subjStepOffY, 0.072, 0.115) ||
      inEllipse(uvBody, c[0] + subjStepOffX, c[1] + 0.025 + subjStepOffY, 0.088, 0.155)
    );
  }

  function triggerSubjectShuffle(targetPose = null) {
    if (reducedMotion || zoomState || subjLoadedTarget < 0.5) return;
    const currentPose = subjShuffling ? subjPoseTo : subjActivePose;
    let nextPose = targetPose;
    if (nextPose === null || nextPose === currentPose) {
      if (currentPose !== 0 && Math.random() < 0.58) {
        nextPose = 0;
      } else {
        const candidates = [];
        for (let p = 0; p < SUBJ_POSE_COUNT; p++) {
          if (p !== currentPose) candidates.push(p);
        }
        nextPose = candidates[Math.floor(Math.random() * candidates.length)];
      }
    }
    subjPoseFrom = currentPose;
    subjPoseTo = nextPose;
    subjActivePose = currentPose;
    subjStepOffX = 0;
    subjStepOffY = 0;
    subjShuffling = true;
    subjShuffleT = 0;
    needsRender = true;
  }

  function scheduleNextShuffle() {
    if (shuffleTimerId !== null) clearTimeout(shuffleTimerId);
    const delayMs = 4600 + Math.random() * 3800;
    shuffleTimerId = setTimeout(() => {
      if (!document.hidden && !zoomState && !reducedMotion && subjLoadedTarget > 0.5 && !subjShuffling) {
        triggerSubjectShuffle();
      }
      scheduleNextShuffle();
    }, delayMs);
  }
  scheduleNextShuffle();

  function openWallArtLink(newTab = false) {
    const url = ROOM_PROPS.wallArtLink?.url;
    if (!url) return;
    if (newTab) {
      window.open(url, '_blank', 'noopener');
    } else {
      window.location.href = url;
    }
  }

  function getActiveRoomProps() {
    return layout.isPortrait ? PORTRAIT_ROOM_PROPS : ROOM_PROPS;
  }
  function getActiveBooks() {
    return layout.isPortrait ? portraitBookEntries : bookEntries;
  }
  function getActivePlants() {
    return layout.isPortrait ? portraitPlantEntries : plantEntries;
  }

  let touchLampTimer = 0;
  let touchLaptopTimer = 0;

  function screenClientToRoomUvAtDist(clientX, clientY, dist) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const imgX = ndcX * layout.scaleX;
    const imgY = ndcY * layout.scaleY;

    const cam = getActiveCamera();
    const dLoaded = layout.isPortrait ? portraitDepthLoaded : depthLoaded;
    const sx = camShiftX * dLoaded;
    const sy = camShiftY * dLoaded;
    if (Math.hypot(sx, sy) < 1e-4) {
      return [0.5 + imgX * 0.5, 0.5 - imgY * 0.5];
    }

    const xMm = imgX * cam.sensorHalfW;
    const yMm = imgY * cam.sensorHalfH;
    const rMm = Math.hypot(xMm, yMm);
    const sinHalf = Math.min(0.999, rMm / (2.0 * cam.fisheyeLens));
    const theta = 2.0 * Math.asin(sinHalf);
    const dx = rMm > 1e-5 ? xMm / rMm : 0;
    const dy = rMm > 1e-5 ? yMm / rMm : 0;
    const rx = Math.sin(theta) * dx;
    const ry = Math.sin(theta) * dy;
    const rz = Math.cos(theta);

    const b = rx * sx + ry * sy;
    const disc = Math.max(0.01, dist * dist - (sx * sx + sy * sy) + b * b);
    const dPrime = Math.max(0.5, Math.sqrt(disc) - b);

    const ox = rx * dPrime + sx;
    const oy = ry * dPrime + sy;
    const oz = rz * dPrime;
    const orxy = Math.hypot(ox, oy);
    const oTh = Math.atan2(orxy, Math.max(0.05, oz));
    const orMm = 2.0 * cam.fisheyeLens * Math.sin(oTh * 0.5);
    const odx = orxy > 1e-5 ? ox / orxy : 0;
    const ody = orxy > 1e-5 ? oy / orxy : 0;
    return [
      0.5 + ((orMm * odx) / cam.sensorHalfW) * 0.5,
      0.5 - ((orMm * ody) / cam.sensorHalfH) * 0.5,
    ];
  }

  function inEllipse(uv, cx, cy, rx, ry) {
    if (!uv) return false;
    const dx = (uv[0] - cx) / rx;
    const dy = (uv[1] - cy) / ry;
    return dx * dx + dy * dy <= 1.0;
  }

  function triggerPropHover(propId, force = false) {
    if (reducedMotion || !propId) return;
    if (propId === 'books') {
      const books = getActiveBooks();
      const anyActive = books.some((b) => b.active);
      if (force || (!anyActive && booksCooldown <= 0)) {
        booksFlipDir = -booksFlipDir;
        booksCooldown = 0.25;
        books.forEach((b) => {
          b.active = true;
          b.waitDelay = b.delay;
          b.t = 0;
          b.dir = booksFlipDir;
        });
        needsRender = true;
      }
      return;
    }
    if (propId === 'dresser_lamp' && force) {
      touchLampTimer = 1.4;
      needsRender = true;
      return;
    }
    if (propId === 'desk_laptop' && force) {
      touchLaptopTimer = 1.4;
      needsRender = true;
      return;
    }
    const plant = getActivePlants().find((p) => p.id === propId);
    if (plant && (force || (!plant.playing && plant.cooldown <= 0))) {
      plant.playing = true;
      plant.t = 0;
      plant.cooldown = 0.22;
      needsRender = true;
    }
  }

  function inOrientedBox(uv, cx, cy, hx, hy, angle) {
    if (!uv) return false;
    const aK = getActiveSceneAspect();
    const dx = (uv[0] - cx) * aK;
    const dy = uv[1] - cy;
    const c = Math.cos(-angle);
    const s = Math.sin(-angle);
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    return Math.abs(lx) <= hx * aK && Math.abs(ly) <= hy;
  }

  function checkRoomPropHover(clientX, clientY, tileHit) {
    if (tileHit >= 0 || zoomState) {
      hoveredPropId = null;
      hoveredWallArt = null;
      deskLampHover = false;
      dresserLampHover = false;
      nightLampHover = false;
      laptopHover = false;
      return null;
    }

    const props = getActiveRoomProps();
    let hitId = null;
    let wallHit = null;

    const uvLamp = screenClientToRoomUvAtDist(clientX, clientY, props.deskLamp.avgDist);
    deskLampHover = inEllipse(uvLamp, props.deskLamp.cx, props.deskLamp.cy, props.deskLamp.rx, props.deskLamp.ry);
    if (deskLampHover) hitId = 'desk_lamp';

    const uvDresserLamp = screenClientToRoomUvAtDist(clientX, clientY, props.dresserLamp.avgDist);
    dresserLampHover = !hitId && inEllipse(uvDresserLamp, props.dresserLamp.cx, props.dresserLamp.cy, props.dresserLamp.rx, props.dresserLamp.ry);
    if (!hitId && dresserLampHover) hitId = 'dresser_lamp';

    const uvNightLamp = screenClientToRoomUvAtDist(clientX, clientY, props.nightLamp.avgDist);
    nightLampHover = !hitId && inEllipse(uvNightLamp, props.nightLamp.cx, props.nightLamp.cy, props.nightLamp.rx, props.nightLamp.ry);
    if (!hitId && nightLampHover) hitId = 'night_lamp';

    if (!hitId) {
      const wallList = props.wallArt || [];
      for (let i = 0; i < wallList.length; i++) {
        const wa = wallList[i];
        const uvW = screenClientToRoomUvAtDist(clientX, clientY, wa.avgDist);
        if (inOrientedBox(uvW, wa.cx, wa.cy, wa.hx, wa.hy, wa.angle)) {
          wallHit = wa;
          hitId = wa.id;
          wallHighlightSpot = [wa.cx, wa.cy, wa.spotRx, wa.spotRy];
          break;
        }
      }
    }
    if (wallHit !== hoveredWallArt) {
      hoveredWallArt = wallHit;
      needsRender = true;
    }

    if (reducedMotion) {
      hoveredPropId = hitId;
      deskLampHover = false;
      dresserLampHover = false;
      nightLampHover = false;
      laptopHover = false;
      return hitId;
    }

    if (!hitId) {
      const bh = props.booksHitZone;
      const uvBooks = screenClientToRoomUvAtDist(clientX, clientY, bh.avgDist);
      if (inEllipse(uvBooks, bh.cx, bh.cy, bh.rx, bh.ry)) {
        hitId = 'books';
      }
    }

    if (!hitId) {
      const plants = getActivePlants();
      for (let i = 0; i < plants.length; i++) {
        const p = plants[i];
        const uvP = screenClientToRoomUvAtDist(clientX, clientY, p.avgDist);
        if (inEllipse(uvP, p.cx, p.cy, p.rx, p.ry)) {
          hitId = p.id;
          break;
        }
      }
    }

    const uvLap = screenClientToRoomUvAtDist(clientX, clientY, props.deskLaptop.avgDist);
    laptopHover = !wallHit && !deskLampHover && inEllipse(uvLap, props.deskLaptop.cx, props.deskLaptop.cy, props.deskLaptop.rx, props.deskLaptop.ry);
    if (!hitId && laptopHover) hitId = 'desk_laptop';

    if (hitId && hitId !== hoveredPropId && !wallHit) {
      triggerPropHover(hitId, false);
    }
    if (deskLampHover || dresserLampHover || nightLampHover || laptopHover || wallHit) needsRender = true;
    hoveredPropId = hitId;
    return hitId;
  }

  // ---------- Pointer / Click / Touch / Keyboard ----------

  let downTileIndex = -1;
  let downWallArt = null;
  let downOnSubject = false;

  canvas.addEventListener('pointerdown', (e) => {
    if (zoomState || aboutNavigating) return;
    if (e.button !== 0 && e.button !== 1) return;
    pointerClientX = e.clientX;
    pointerClientY = e.clientY;
    downTileIndex = pickTile(e.clientX, e.clientY);
    downWallArt = null;
    downOnSubject = false;
    if (downTileIndex < 0) {
      if (isPointOnSubject(e.clientX, e.clientY)) {
        downOnSubject = true;
        return;
      }
      const propHit = checkRoomPropHover(e.clientX, e.clientY, -1);
      if (hoveredWallArt) {
        downWallArt = hoveredWallArt;
      } else if (e.button === 0 && propHit) {
        triggerPropHover(propHit, true);
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (zoomState || aboutNavigating) return;
    if (e.pointerType !== 'mouse') {
      // Smooth 3D depth parallax & plant/book touch-swipe reactions on mobile!
      if (!reducedMotion) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
          const ny = clamp(1 - ((e.clientY - rect.top) / rect.height) * 2, -1, 1);
          targetMouseX = nx * 0.72;
          targetMouseY = ny * 0.72;
          needsRender = true;
        }
      }
      const hitT = pickTile(e.clientX, e.clientY);
      if (hitT < 0) checkRoomPropHover(e.clientX, e.clientY, -1);
      return;
    }
    pointerOnCanvas = true;
    pointerClientX = e.clientX;
    pointerClientY = e.clientY;

    if (!reducedMotion) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        const ny = clamp(1 - ((e.clientY - rect.top) / rect.height) * 2, -1, 1);
        if (Math.abs(nx - targetMouseX) > 1e-4 || Math.abs(ny - targetMouseY) > 1e-4) {
          targetMouseX = nx;
          targetMouseY = ny;
          needsRender = true;
        }
      }
    }

    const hit = pickTile(e.clientX, e.clientY);
    if (hit !== hoveredIndex) {
      hoveredIndex = hit;
      touchSelectedIndex = -1;
      needsRender = true;
    }
    const onSubj = hit < 0 && isPointOnSubject(e.clientX, e.clientY);
    if (onSubj !== subjectHovered) {
      subjectHovered = onSubj;
      syncClickMeArc();
    }
    if (onSubj) {
      hoveredWallArt = null;
      deskLampHover = false;
      dresserLampHover = false;
      nightLampHover = false;
      laptopHover = false;
    } else {
      checkRoomPropHover(e.clientX, e.clientY, hit);
    }
    syncPreviewCard();
    canvas.style.cursor = hit >= 0 || hoveredWallArt || subjectHovered ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerup', (e) => {
    if (zoomState || aboutNavigating) return;
    const hit = pickTile(e.clientX, e.clientY);
    const isTouch = e.pointerType !== 'mouse';

    if (!isTouch) {
      hoveredIndex = hit;
      const onSubj = hit < 0 && isPointOnSubject(e.clientX, e.clientY);
      subjectHovered = onSubj;
      syncClickMeArc();
      if (!onSubj) checkRoomPropHover(e.clientX, e.clientY, hit);
      syncPreviewCard();
      canvas.style.cursor = hit >= 0 || hoveredWallArt || subjectHovered ? 'pointer' : 'default';
      if (hit >= 0 && hit === downTileIndex) {
        const newTab = e.button === 1 || e.metaKey || e.ctrlKey || e.shiftKey;
        startZoomTransition(hit, newTab);
      } else if (hit < 0 && onSubj && downOnSubject && downTileIndex < 0) {
        const newTab = e.button === 1 || e.metaKey || e.ctrlKey || e.shiftKey;
        openAboutPage(newTab);
      } else if (hit < 0 && hoveredWallArt && downWallArt && downTileIndex < 0) {
        const newTab = e.button === 1 || e.metaKey || e.ctrlKey || e.shiftKey;
        openWallArtLink(newTab);
      }
    } else {
      pointerClientX = e.clientX;
      pointerClientY = e.clientY;
      if (hit < 0) {
        touchSelectedIndex = -1;
        if (downOnSubject && isPointOnSubject(e.clientX, e.clientY)) {
          openAboutPage(false);
          return;
        }
        checkRoomPropHover(e.clientX, e.clientY, -1);
        if (hoveredWallArt && downWallArt) {
          openWallArtLink(false);
          return;
        }
      } else if (hit === touchSelectedIndex) {
        startZoomTransition(hit, false);
        return;
      } else {
        touchSelectedIndex = hit;
      }
      syncPreviewCard();
      needsRender = true;
    }
  });

  canvas.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      const hit = pickTile(e.clientX, e.clientY);
      if (hit >= 0) {
        e.preventDefault();
        startZoomTransition(hit, true);
      } else if (isPointOnSubject(e.clientX, e.clientY)) {
        e.preventDefault();
        openAboutPage(true);
      } else {
        checkRoomPropHover(e.clientX, e.clientY, -1);
        if (hoveredWallArt) {
          e.preventDefault();
          openWallArtLink(true);
        }
      }
    }
  });

  canvas.addEventListener('pointerleave', () => {
    pointerOnCanvas = false;
    hoveredPropId = null;
    hoveredWallArt = null;
    subjectHovered = false;
    deskLampHover = false;
    dresserLampHover = false;
    nightLampHover = false;
    laptopHover = false;
    syncClickMeArc();
    if (!zoomState) {
      hoveredIndex = -1;
      targetMouseX = 0;
      targetMouseY = 0;
      syncPreviewCard();
      canvas.style.cursor = 'default';
      needsRender = true;
    }
  });

  navLinks.forEach((link) => {
    const idx = Number(link.dataset.tileIndex);
    link.addEventListener('focus', () => {
      if (zoomState) return;
      keyboardFocusIndex = idx;
      syncPreviewCard();
      needsRender = true;
    });
    link.addEventListener('blur', () => {
      if (keyboardFocusIndex === idx) {
        keyboardFocusIndex = -1;
        syncPreviewCard();
        needsRender = true;
      }
    });
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reducedMotion) return;
      e.preventDefault();
      startZoomTransition(idx, false);
    });
  });

  // ---------- Render Loop (Idle-Smart — Zero Idle GPU Burn!) ----------

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0.922, 0.898, 0.847, 1.0);

  let lastTime = null;

  function frame(now) {
    requestAnimationFrame(frame);

    const dt = lastTime === null ? 0 : clamp((now - lastTime) / 1000, 0, 0.05);
    lastTime = now;

    if (previewVisible && previewEl && !zoomState) {
      const follow = reducedMotion ? 1 : 1 - Math.exp(-22.0 * dt);
      const dx = previewTargetX - previewX;
      const dy = previewTargetY - previewY;
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        previewX += dx * follow;
        previewY += dy * follow;
        previewEl.style.setProperty('--px', `${previewX.toFixed(1)}px`);
        previewEl.style.setProperty('--py', `${previewY.toFixed(1)}px`);
      }
    }

    let animating = false;
    let zoomProgress = 0;

    const fadeSmooth = 1 - Math.exp(-10.0 * dt);
    if (Math.abs(roomLoadedTarget - roomLoaded) > 1e-3) {
      roomLoaded += (roomLoadedTarget - roomLoaded) * fadeSmooth;
      animating = true;
    } else {
      roomLoaded = roomLoadedTarget;
    }
    if (Math.abs(depthLoadedTarget - depthLoaded) > 1e-3) {
      depthLoaded += (depthLoadedTarget - depthLoaded) * fadeSmooth;
      animating = true;
    } else {
      depthLoaded = depthLoadedTarget;
    }
    if (Math.abs(portraitRoomLoadedTarget - portraitRoomLoaded) > 1e-3) {
      portraitRoomLoaded += (portraitRoomLoadedTarget - portraitRoomLoaded) * fadeSmooth;
      animating = true;
    } else {
      portraitRoomLoaded = portraitRoomLoadedTarget;
    }
    if (Math.abs(portraitDepthLoadedTarget - portraitDepthLoaded) > 1e-3) {
      portraitDepthLoaded += (portraitDepthLoadedTarget - portraitDepthLoaded) * fadeSmooth;
      animating = true;
    } else {
      portraitDepthLoaded = portraitDepthLoadedTarget;
    }
    if (Math.abs(subjLoadedTarget - subjLoaded) > 1e-3) {
      subjLoaded += (subjLoadedTarget - subjLoaded) * fadeSmooth;
      animating = true;
    } else {
      subjLoaded = subjLoadedTarget;
    }
    if (Math.abs(subjDepthLoadedTarget - subjDepthLoaded) > 1e-3) {
      subjDepthLoaded += (subjDepthLoadedTarget - subjDepthLoaded) * fadeSmooth;
      animating = true;
    } else {
      subjDepthLoaded = subjDepthLoadedTarget;
    }
    const activeBooks = getActiveBooks();
    const activePlants = getActivePlants();
    for (let i = 0; i < activeBooks.length; i++) {
      const b = activeBooks[i];
      if (Math.abs(b.loadedTarget - b.loaded) > 1e-3) {
        b.loaded += (b.loadedTarget - b.loaded) * fadeSmooth;
        animating = true;
      } else {
        b.loaded = b.loadedTarget;
      }
    }
    for (let i = 0; i < activePlants.length; i++) {
      const p = activePlants[i];
      if (Math.abs(p.loadedTarget - p.loaded) > 1e-3) {
        p.loaded += (p.loadedTarget - p.loaded) * fadeSmooth;
        animating = true;
      } else {
        p.loaded = p.loadedTarget;
      }
    }

    // Dismiss handwritten signature loader cleanly as soon as the active room + subject + props are ready!
    if (!loaderDismissed) {
      const activeRoomReady = layout.isPortrait ? portraitRoomLoadedTarget >= 1 : roomLoadedTarget >= 1;
      const propsReady = activeBooks.every((b) => b.loadedTarget >= 1) && activePlants.every((p) => p.loadedTarget >= 1);
      if (activeRoomReady && subjLoadedTarget >= 1 && propsReady) {
        dismissSigLoader();
      }
    }

    // Step real 3D room prop animations (3 staggered books, real 3D plants, warm lamp/laptop glows)
    if (!reducedMotion) {
      if (booksCooldown > 0) booksCooldown = Math.max(0, booksCooldown - dt);
      if (touchLampTimer > 0) {
        touchLampTimer = Math.max(0, touchLampTimer - dt);
        animating = true;
      }
      if (touchLaptopTimer > 0) {
        touchLaptopTimer = Math.max(0, touchLaptopTimer - dt);
        animating = true;
      }
      for (let i = 0; i < activeBooks.length; i++) {
        const b = activeBooks[i];
        if (!b.active) continue;
        animating = true;
        if (b.waitDelay > 0) {
          b.waitDelay = Math.max(0, b.waitDelay - dt);
          continue;
        }
        b.t += dt;
        const dur1 = 0.48;
        const dur2 = 0.30;
        if (b.t < dur1) {
          const p = b.t / dur1;
          b.hop = Math.pow(Math.sin(Math.PI * p), 0.90);
          b.tilt = Math.sin(Math.PI * 2.0 * p) * b.tiltAmp * b.dir;
        } else if (b.t < dur1 + dur2) {
          const p2 = (b.t - dur1) / dur2;
          b.hop = Math.sin(Math.PI * p2) * 0.22;
          b.tilt = -Math.sin(Math.PI * p2) * (b.tiltAmp * 0.32) * b.dir;
        } else {
          b.active = false;
          b.hop = 0;
          b.tilt = 0;
        }
      }

      // Real 3D Cycles 6-frame plant leaf-rustle animations (0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 0)
      for (let i = 0; i < activePlants.length; i++) {
        const p = activePlants[i];
        if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
        if (p.playing) {
          p.t += dt;
          const totalDur = 0.64;
          if (p.t < totalDur) {
            const fPos = (p.t / totalDur) * p.frames;
            const fIdx = Math.floor(fPos);
            p.frameA = fIdx % p.frames;
            p.frameB = (fIdx + 1) % p.frames;
            p.frameMix = smoothstep(0.28, 0.72, fPos - fIdx);
            animating = true;
          } else {
            p.playing = false;
            p.t = 0;
            p.frameA = 0;
            p.frameB = 0;
            p.frameMix = 0;
          }
        }
      }

      // Cozy mushroom lamps, laptop & soft gallery wall art spotlight hover glow
      const glowSmooth = 1 - Math.exp(-8.5 * dt);
      const lampTarget = deskLampHover ? 1.0 : 0.0;
      if (Math.abs(lampTarget - deskLampGlow) > 1e-3) {
        deskLampGlow += (lampTarget - deskLampGlow) * glowSmooth;
        animating = true;
      } else {
        deskLampGlow = lampTarget;
      }
      const drLampTarget = (dresserLampHover || touchLampTimer > 0) ? 1.0 : 0.0;
      if (Math.abs(drLampTarget - dresserLampGlow) > 1e-3) {
        dresserLampGlow += (drLampTarget - dresserLampGlow) * glowSmooth;
        animating = true;
      } else {
        dresserLampGlow = drLampTarget;
      }
      const nlLampTarget = nightLampHover ? 1.0 : 0.0;
      if (Math.abs(nlLampTarget - nightLampGlow) > 1e-3) {
        nightLampGlow += (nlLampTarget - nightLampGlow) * glowSmooth;
        animating = true;
      } else {
        nightLampGlow = nlLampTarget;
      }
      const lapTarget = (laptopHover || touchLaptopTimer > 0) ? 1.0 : 0.0;
      if (Math.abs(lapTarget - laptopGlow) > 1e-3) {
        laptopGlow += (lapTarget - laptopGlow) * glowSmooth;
        animating = true;
      } else {
        laptopGlow = lapTarget;
      }
      const wallTarget = hoveredWallArt ? 1.0 : 0.0;
      if (Math.abs(wallTarget - wallHighlightAmt) > 1e-3) {
        wallHighlightAmt += (wallTarget - wallHighlightAmt) * glowSmooth;
        animating = true;
      } else {
        wallHighlightAmt = wallTarget;
      }

      // Mobile chibi William: happily scampers around the red rug weaving between icons!
      if (layout.isPortrait && !zoomState && !aboutNavigating && subjLoadedTarget > 0.5) {
        if (!chibiInitialized) {
          chibiInitialized = true;
          chibiUvX = PORTRAIT_RUG.cx;
          chibiUvY = PORTRAIT_RUG.cy;
          pickChibiWaypoint();
        }
        animating = true;
        if (chibiPauseTimer > 0) {
          chibiPauseTimer = Math.max(0, chibiPauseTimer - dt);
          const settle = 1 - Math.exp(-12.0 * dt);
          chibiHop *= 1 - settle;
          chibiTilt *= 1 - settle;
          chibiVelU *= 1 - settle;
          chibiVelV *= 1 - settle;
          if (chibiPauseTimer <= 0) {
            pickChibiWaypoint();
          }
        } else {
          const aspectK = getActiveSceneAspect();
          let dirU = (chibiTargetU - chibiUvX) * aspectK;
          let dirV = chibiTargetV - chibiUvY;
          const distToTarget = Math.hypot(dirU, dirV);

          if (distToTarget < 0.016) {
            chibiPauseTimer = 0.65 + Math.random() * 1.1;
            subjActivePose = 0;
          } else {
            dirU /= distToTarget;
            dirV /= distToTarget;

            // Gentle obstacle steering so chibi William curves naturally around every floor icon!
            const tileUvs = getTileRoomUvs();
            let repelU = 0;
            let repelV = 0;
            const avoidR = 0.085;
            for (let i = 0; i < tileUvs.length; i++) {
              const ou = (chibiUvX - tileUvs[i][0]) * aspectK;
              const ov = chibiUvY - tileUvs[i][1];
              const od = Math.hypot(ou, ov);
              if (od < avoidR && od > 1e-4) {
                const str = Math.pow((avoidR - od) / avoidR, 2) * 1.65;
                repelU += (ou / od) * str;
                repelV += (ov / od) * str;
              }
            }

            let steerU = dirU + repelU;
            let steerV = dirV + repelV;
            const sLen = Math.hypot(steerU, steerV) || 1;
            steerU /= sLen;
            steerV /= sLen;

            const speed = 0.072;
            const velSmooth = 1 - Math.exp(-8.5 * dt);
            chibiVelU += ((steerU * speed) / aspectK - chibiVelU) * velSmooth;
            chibiVelV += (steerV * speed - chibiVelV) * velSmooth;

            chibiUvX += chibiVelU * dt;
            chibiUvY += chibiVelV * dt;

            // Keep gently inside the visible red circular rug
            const ru = (chibiUvX - PORTRAIT_RUG.cx) / PORTRAIT_RUG.rx;
            const rv = (chibiUvY - PORTRAIT_RUG.cy) / PORTRAIT_RUG.ry;
            const rLen = Math.hypot(ru, rv);
            if (rLen > 1.0) {
              chibiUvX = PORTRAIT_RUG.cx + (ru / rLen) * PORTRAIT_RUG.rx;
              chibiUvY = PORTRAIT_RUG.cy + (rv / rLen) * PORTRAIT_RUG.ry;
            }

            if (Math.abs(chibiVelU) > 0.006) {
              chibiFlipX = chibiVelU < 0 ? -1.0 : 1.0;
            }
            chibiRunPhase += dt * 16.5;
            chibiHop = Math.abs(Math.sin(chibiRunPhase)) * 0.0072;
            chibiTilt = Math.sin(chibiRunPhase) * 0.085;
            chibiPoseTimer += dt;
            if (chibiPoseTimer >= 0.16) {
              chibiPoseTimer = 0;
              subjActivePose = (subjActivePose + 1) % SUBJ_POSE_COUNT;
            }
          }
        }
      } else if (subjShuffling) {
        // Desktop subtle occasional carpet-shuffling stance step (100% solid, zero ghost crossfade!)
        subjShuffleT += dt;
        const p = clamp(subjShuffleT / SUBJ_SHUFFLE_DUR, 0, 1);
        const cA = SUBJ_POSE_CENTROIDS[subjPoseFrom] || SUBJ_POSE_CENTROIDS[0];
        const cB = SUBJ_POSE_CENTROIDS[subjPoseTo] || SUBJ_POSE_CENTROIDS[0];
        const dx = cB[0] - cA[0];
        const dy = cB[1] - cA[1];
        const lift = Math.sin(Math.PI * p) * 0.0045;
        if (p < 0.5) {
          const e = easeInOutCubic(p * 2.0);
          subjActivePose = subjPoseFrom;
          subjStepOffX = dx * 0.46 * e;
          subjStepOffY = dy * 0.46 * e - lift;
        } else {
          const e = 1.0 - easeOutQuart((p - 0.5) * 2.0);
          subjActivePose = subjPoseTo;
          subjStepOffX = -dx * 0.46 * e;
          subjStepOffY = -dy * 0.46 * e - lift;
        }
        animating = true;
        if (p >= 1) {
          subjActivePose = subjPoseTo;
          subjPoseFrom = subjPoseTo;
          subjStepOffX = 0;
          subjStepOffY = 0;
          subjShuffling = false;
          subjShuffleT = 0;
        }
      }
    }

    if (zoomState) {
      animating = true;
      if (zoomState.startTime === null) zoomState.startTime = now;
      zoomProgress = clamp((now - zoomState.startTime) / zoomState.duration, 0, 1);

      if (zoomState.dir === 'in') {
        const aEase = easeInOutCubic(zoomProgress);
        const zEase = easeInCubic(zoomProgress);

        camShiftX = zoomState.startShiftX * (1 - aEase);
        camShiftY = zoomState.startShiftY * (1 - aEase);
        camCenterX = mix(zoomState.startX, zoomState.targetX, aEase);
        camCenterY = mix(zoomState.startY, zoomState.targetY, aEase);
        camAnchorX = zoomState.startX * (1 - aEase);
        camAnchorY = zoomState.startY * (1 - aEase);
        camZoom = mix(zoomState.startZoom, zoomState.endZoom, zEase);
        objFlatten = smoothstep(0.15, 0.80, zoomProgress);

        const veil = smoothstep(0.52, 0.98, zoomProgress);
        if (zoomVeil) {
          zoomVeil.style.setProperty('--veil-opacity', veil.toFixed(3));
        }

        if (zoomProgress >= 1 && !zoomState.navigated) {
          zoomState.navigated = true;
          try {
            sessionStorage.setItem(
              'choikim:navTransition',
              JSON.stringify({ type: 'zoom-in', slug: zoomState.slug })
            );
          } catch {
            // Ignore storage restrictions.
          }
          window.location.href = zoomState.href;
        }
      } else {
        const aEase = easeInOutCubic(zoomProgress);
        const zEase = easeOutQuart(zoomProgress);

        camShiftX = 0;
        camShiftY = 0;
        camCenterX = zoomState.targetX;
        camCenterY = zoomState.targetY;
        camAnchorX = zoomState.targetX * aEase;
        camAnchorY = zoomState.targetY * aEase;
        camZoom = mix(zoomState.startZoom, zoomState.endZoom, zEase);
        objFlatten = 1 - smoothstep(0.10, 0.72, zoomProgress);

        const veil = 1 - smoothstep(0.0, 0.36, zoomProgress);
        if (zoomVeil) {
          zoomVeil.style.setProperty('--veil-opacity', veil.toFixed(3));
        }

        if (zoomProgress >= 1) {
          resetZoomState();
        }
      }
    } else {
      camCenterX = 0;
      camCenterY = 0;
      camAnchorX = 0;
      camAnchorY = 0;
      camZoom = 1.0;
      objFlatten = 0.0;

      // Smooth, weighted 3D camera shift driven by mouse position (zero twitchiness)
      const shiftTargetX = reducedMotion ? 0 : targetMouseX * ROOM_SCENE_CONFIG.parallaxShiftX;
      const shiftTargetY = reducedMotion ? 0 : targetMouseY * ROOM_SCENE_CONFIG.parallaxShiftY;
      const shiftSmooth = reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
      if (
        Math.abs(shiftTargetX - camShiftX) > 1e-4 ||
        Math.abs(shiftTargetY - camShiftY) > 1e-4
      ) {
        camShiftX += (shiftTargetX - camShiftX) * shiftSmooth;
        camShiftY += (shiftTargetY - camShiftY) * shiftSmooth;
        animating = true;
        if (pointerOnCanvas) {
          const liveHit = pickTile(pointerClientX, pointerClientY);
          if (liveHit !== hoveredIndex) {
            hoveredIndex = liveHit;
            touchSelectedIndex = -1;
            syncPreviewCard();
            canvas.style.cursor = liveHit >= 0 ? 'pointer' : 'default';
          }
        }
      } else {
        camShiftX = shiftTargetX;
        camShiftY = shiftTargetY;
      }
    }

    const currentActive = activeIndex();
    const hoverSmooth = reducedMotion ? 1 : 1 - Math.exp(-16.0 * dt);

    for (let i = 0; i < tileEntries.length; i++) {
      const e = tileEntries[i];
      const hTarget = i === currentActive ? 1 : 0;
      if (Math.abs(hTarget - e.hoverAmt) > 1e-3) {
        e.hoverAmt += (hTarget - e.hoverAmt) * hoverSmooth;
        animating = true;
      } else {
        e.hoverAmt = hTarget;
      }
      if (Math.abs(e.favLoadedTarget - e.favLoaded) > 1e-3) {
        e.favLoaded += (e.favLoadedTarget - e.favLoaded) * fadeSmooth;
        animating = true;
      } else {
        e.favLoaded = e.favLoadedTarget;
      }
    }

    if (!needsRender && !animating) return;
    needsRender = false;
    const liveCamPos = getLiveCamPos(camShiftX, camShiftY);
    syncClickMeArc();
    syncGroupOutlines(liveCamPos);
    syncMobileGalleryArc(liveCamPos);

    const activeCam = getActiveCamera();
    const activeAspect = getActiveSceneAspect();
    const activeRoomTex = layout.isPortrait ? portraitRoomTex : roomTex;
    const activeDepthTex = layout.isPortrait ? portraitDepthTex : depthTex;
    const activeRoomLoaded = layout.isPortrait ? portraitRoomLoaded : roomLoaded;
    const activeDepthLoaded = layout.isPortrait ? portraitDepthLoaded : depthLoaded;

    // ---- PASS 1: Exact Depth-Locked 3D Parallax Fisheye Room (Zero UV Distortion!) ----
    gl.disable(gl.BLEND);
    gl.useProgram(roomProg);
    gl.bindVertexArray(roomVao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, activeRoomTex);
    gl.uniform1i(roomUniforms.uRoomTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, activeDepthTex);
    gl.uniform1i(roomUniforms.uDepthTex, 1);

    gl.uniform2f(roomUniforms.uCoverScale, layout.scaleX, layout.scaleY);
    gl.uniform2f(roomUniforms.uCamCenter, camCenterX, camCenterY);
    gl.uniform2f(roomUniforms.uCamAnchor, camAnchorX, camAnchorY);
    gl.uniform1f(roomUniforms.uCamZoom, camZoom);
    gl.uniform1f(roomUniforms.uRoomLoaded, activeRoomLoaded);
    gl.uniform1f(roomUniforms.uDepthLoaded, activeDepthLoaded);
    gl.uniform2f(roomUniforms.uCamShift, camShiftX, camShiftY);
    gl.uniform1f(roomUniforms.uFisheyeLens, activeCam.fisheyeLens);
    gl.uniform2f(roomUniforms.uSensorHalf, activeCam.sensorHalfW, activeCam.sensorHalfH);
    gl.uniform1f(roomUniforms.uInvDepthMax, ROOM_SCENE_CONFIG.invDepthMax);
    const activeProps = getActiveRoomProps();
    gl.uniform1f(roomUniforms.uDeskLampGlow, layout.isPortrait ? 0.0 : deskLampGlow);
    gl.uniform1f(roomUniforms.uDresserLampGlow, dresserLampGlow);
    gl.uniform1f(roomUniforms.uNightLampGlow, layout.isPortrait ? 0.0 : nightLampGlow);
    gl.uniform1f(roomUniforms.uLaptopGlow, laptopGlow);
    gl.uniform2f(roomUniforms.uDresserLampUv, activeProps.dresserLamp.cx, activeProps.dresserLamp.cy);
    gl.uniform2f(roomUniforms.uLaptopUv, activeProps.deskLaptop.cx, activeProps.deskLaptop.cy);
    gl.uniform4fv(roomUniforms.uWallHighlight, wallHighlightSpot);
    gl.uniform1f(roomUniforms.uWallHighlightAmt, wallHighlightAmt);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // ---- PASS 2 & 3: Real 3D-Animated Plants & Individually Jumping Floor Books (BOTH Desktop & Portrait!) ----
    gl.enable(gl.BLEND);
    gl.useProgram(plantAnimProg);
    gl.bindVertexArray(roomVao);
    gl.uniform2f(plantAnimUniforms.uCoverScale, layout.scaleX, layout.scaleY);
    gl.uniform2f(plantAnimUniforms.uCamCenter, camCenterX, camCenterY);
    gl.uniform2f(plantAnimUniforms.uCamAnchor, camAnchorX, camAnchorY);
    gl.uniform1f(plantAnimUniforms.uCamZoom, camZoom);
    gl.uniform1f(plantAnimUniforms.uDepthLoaded, activeDepthLoaded);
    gl.uniform2f(plantAnimUniforms.uCamShift, camShiftX, camShiftY);
    gl.uniform1f(plantAnimUniforms.uFisheyeLens, activeCam.fisheyeLens);
    gl.uniform2f(plantAnimUniforms.uSensorHalf, activeCam.sensorHalfW, activeCam.sensorHalfH);
    gl.uniform1i(plantAnimUniforms.uPlantTex, 0);

    for (let i = 0; i < activePlants.length; i++) {
      const p = activePlants[i];
      if (p.loaded < 0.005) continue;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniform1f(plantAnimUniforms.uPlantLoaded, p.loaded);
      gl.uniform4fv(plantAnimUniforms.uPlantCrop, p.cropUv);
      gl.uniform1f(plantAnimUniforms.uPlantDist, p.avgDist);
      gl.uniform1f(plantAnimUniforms.uFrameA, p.frameA);
      gl.uniform1f(plantAnimUniforms.uFrameB, p.frameB);
      gl.uniform1f(plantAnimUniforms.uFrameMix, p.frameMix);
      gl.uniform1f(plantAnimUniforms.uNumFrames, p.frames);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.useProgram(booksProg);
    gl.bindVertexArray(roomVao);
    gl.uniform2f(booksUniforms.uCoverScale, layout.scaleX, layout.scaleY);
    gl.uniform2f(booksUniforms.uCamCenter, camCenterX, camCenterY);
    gl.uniform2f(booksUniforms.uCamAnchor, camAnchorX, camAnchorY);
    gl.uniform1f(booksUniforms.uCamZoom, camZoom);
    gl.uniform1f(booksUniforms.uDepthLoaded, activeDepthLoaded);
    gl.uniform2f(booksUniforms.uCamShift, camShiftX, camShiftY);
    gl.uniform1f(booksUniforms.uFisheyeLens, activeCam.fisheyeLens);
    gl.uniform2f(booksUniforms.uSensorHalf, activeCam.sensorHalfW, activeCam.sensorHalfH);
    gl.uniform1f(booksUniforms.uRoomAspect, activeAspect);
    gl.uniform1i(booksUniforms.uBooksTex, 0);

    for (let i = 0; i < activeBooks.length; i++) {
      const b = activeBooks[i];
      if (b.loaded < 0.005) continue;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform1f(booksUniforms.uBooksLoaded, b.loaded);
      gl.uniform4fv(booksUniforms.uBooksCrop, b.cropUv);
      gl.uniform2f(booksUniforms.uBooksCenter, b.cx, b.cy);
      gl.uniform1f(booksUniforms.uBooksDist, b.avgDist);
      gl.uniform2fv(booksUniforms.uHopVec, b.hopVec);
      gl.uniform1f(booksUniforms.uHopScale, b.hopScale);
      gl.uniform1f(booksUniforms.uBookHop, b.hop);
      gl.uniform1f(booksUniforms.uBookTilt, b.tilt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function drawSubjectPass() {
      if (subjLoaded <= 0.005) return;
      gl.useProgram(subjProg);
      gl.bindVertexArray(roomVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, subjTex);
      gl.uniform1i(subjUniforms.uSubjTex, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, subjDepthTex);
      gl.uniform1i(subjUniforms.uSubjDepthTex, 1);

      gl.uniform2f(subjUniforms.uCoverScale, layout.scaleX, layout.scaleY);
      gl.uniform2f(subjUniforms.uCamCenter, camCenterX, camCenterY);
      gl.uniform2f(subjUniforms.uCamAnchor, camAnchorX, camAnchorY);
      gl.uniform1f(subjUniforms.uCamZoom, camZoom);
      gl.uniform1f(subjUniforms.uSubjLoaded, subjLoaded);
      gl.uniform1f(subjUniforms.uSubjDepthLoaded, subjDepthLoaded);
      gl.uniform2f(subjUniforms.uCamShift, camShiftX, camShiftY);
      gl.uniform1f(subjUniforms.uFisheyeLens, activeCam.fisheyeLens);
      gl.uniform2f(subjUniforms.uSensorHalf, activeCam.sensorHalfW, activeCam.sensorHalfH);
      gl.uniform1f(subjUniforms.uInvDepthMax, ROOM_SCENE_CONFIG.invDepthMax);
      gl.uniform4fv(subjUniforms.uSubjCrop, ROOM_SCENE_CONFIG.subjectCropUv);
      gl.uniform1f(subjUniforms.uNumPoses, SUBJ_POSE_COUNT);
      gl.uniform1f(subjUniforms.uPose, subjActivePose);
      gl.uniform2f(subjUniforms.uStepUvOffset, subjStepOffX, subjStepOffY);
      gl.uniform1f(subjUniforms.uSubjScale, layout.isPortrait ? CHIBI_SCALE : 1.0);
      gl.uniform2f(subjUniforms.uSubjAnchorUv, layout.isPortrait ? chibiUvX : 0.4865, layout.isPortrait ? chibiUvY : 0.5634);
      gl.uniform1f(subjUniforms.uSubjFlipX, layout.isPortrait ? chibiFlipX : 1.0);
      gl.uniform1f(subjUniforms.uSubjHop, layout.isPortrait ? chibiHop : 0.0);
      gl.uniform1f(subjUniforms.uSubjTilt, layout.isPortrait ? chibiTilt : 0.0);
      gl.uniform1f(subjUniforms.uRoomAspect, activeAspect);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function drawTileRange(list) {
      if (!list.length) return;
      gl.useProgram(objProg);
      gl.bindVertexArray(objMesh.vao);

      gl.uniform3fv(objUniforms.uCamPos, liveCamPos);
      gl.uniform3fv(objUniforms.uCamRight, activeCam.right);
      gl.uniform3fv(objUniforms.uCamUp, activeCam.up);
      gl.uniform3fv(objUniforms.uCamForward, activeCam.forward);
      gl.uniform2f(objUniforms.uCoverScale, layout.scaleX, layout.scaleY);
      gl.uniform1f(objUniforms.uFisheyeLens, activeCam.fisheyeLens);
      gl.uniform2f(objUniforms.uSensorHalf, activeCam.sensorHalfW, activeCam.sensorHalfH);
      gl.uniform2f(objUniforms.uCamCenter, camCenterX, camCenterY);
      gl.uniform2f(objUniforms.uCamAnchor, camAnchorX, camAnchorY);
      gl.uniform1f(objUniforms.uCamZoom, camZoom);
      gl.uniform1i(objUniforms.uFavTex, 0);

      for (let k = 0; k < list.length; k++) {
        const { entry, i } = list[k];
        const { tile } = entry;
        const isActive = i === currentActive;

        let alpha = 1.0;
        if (zoomState) {
          const zFade =
            zoomState.dir === 'in'
              ? 1 - smoothstep(0.06, 0.48, zoomProgress) * 0.96
              : smoothstep(0.14, 0.78, zoomProgress);
          alpha = isActive ? 1.0 : Math.max(0.0, zFade);
        }

        const hoverScale = 1.0 + entry.hoverAmt * (zoomState ? 0.03 : 0.08);
        const hoverLift = entry.hoverAmt * (zoomState ? 0.20 : 0.75);

        gl.uniform3fv(objUniforms.uObjPos, tile.pos);
        gl.uniform3fv(objUniforms.uObjRight, tile.rightAxis);
        gl.uniform3fv(objUniforms.uObjUp, tile.upAxis);
        gl.uniform3fv(objUniforms.uObjNormal, tile.normal);
        gl.uniform1f(objUniforms.uHalfSize, tile.halfSize * hoverScale);
        gl.uniform1f(objUniforms.uHoverLift, hoverLift);
        if (tile.arc) {
          const rSpan = (tile.arc.rOuter - tile.arc.rInner) * 0.5 * hoverScale;
          const thSpan = (tile.arc.thetaRight - tile.arc.thetaLeft) * 0.5 * hoverScale;
          const thC = 0.5 * (tile.arc.thetaLeft + tile.arc.thetaRight);
          gl.uniform4f(
            objUniforms.uArcParams,
            tile.arc.rMid - rSpan,
            tile.arc.rMid + rSpan,
            thC - thSpan,
            thC + thSpan
          );
          gl.uniform1f(objUniforms.uArcFlipV, tile.arc.flipV);
          gl.uniform1f(objUniforms.uArcAspect, tile.arc.aspect);
        } else {
          gl.uniform4f(objUniforms.uArcParams, 0.0, 0.0, 0.0, 0.0);
          gl.uniform1f(objUniforms.uArcFlipV, 1.0);
          gl.uniform1f(objUniforms.uArcAspect, 1.0);
        }
        const bgHex = (entry.project.favBg || entry.project.cardBg || '#ffffff').replace('#', '');
        const bgInt = parseInt(bgHex.length === 3 ? bgHex.split('').map((c) => c + c).join('') : bgHex, 16);
        const br = Number.isFinite(bgInt) ? ((bgInt >> 16) & 255) / 255 : 1.0;
        const bg = Number.isFinite(bgInt) ? ((bgInt >> 8) & 255) / 255 : 1.0;
        const bb = Number.isFinite(bgInt) ? (bgInt & 255) / 255 : 1.0;
        gl.uniform3f(objUniforms.uCardBg, br, bg, bb);
        gl.uniform1f(objUniforms.uFlatten, isActive ? objFlatten : 0.0);
        gl.uniform1f(objUniforms.uHover, entry.hoverAmt);
        gl.uniform1f(objUniforms.uAlpha, alpha);
        gl.uniform1f(objUniforms.uFavLoaded, entry.favLoaded);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, entry.favTex);
        gl.drawElements(gl.TRIANGLES, objMesh.count, gl.UNSIGNED_SHORT, 0);
      }
    }

    // Strict back-to-front painter's order:
    //  - Desktop: Subject -> Resting floor tiles -> Lifted/hovered/zooming tile on top
    //  - Mobile:  Resting floor tiles (flat on rug) -> Chibi William (upright on rug) -> Lifted/selected tile on top!
    const drawOrder = tileEntries
      .map((entry, i) => ({
        entry,
        i,
        sortKey: entry.tile ? -entry.tile.restDist + entry.hoverAmt * 100.0 : -999,
      }))
      .filter((item) => Boolean(item.entry.tile))
      .sort((a, b) => a.sortKey - b.sortKey);

    if (!layout.isPortrait) {
      drawSubjectPass();
      drawTileRange(drawOrder);
    } else {
      const restingTiles = drawOrder.filter((item) => item.entry.hoverAmt <= 0.02);
      const liftedTiles = drawOrder.filter((item) => item.entry.hoverAmt > 0.02);
      drawTileRange(restingTiles);
      if (!zoomState) {
        drawSubjectPass();
      }
      drawTileRange(liftedTiles);
    }

    gl.bindVertexArray(null);
  }

  requestAnimationFrame(frame);
}

initFisheyeFloorGallery();
