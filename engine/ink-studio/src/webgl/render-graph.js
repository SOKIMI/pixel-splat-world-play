import{textureAddressAxisGLSL as Fe}from"./texture-address.js";import{layerSamplingGLSL as we,depthLayerSamplingGLSL as Ge,createCompositeDepth as Ie,captureFrameCamera as je}from"./frame-composite.js";import{createRenderEffects as He}from"./render-effects.js";import{inspectionDepth as be}from"./inspection.js";const Ne=Symbol("render graph raster capture"),Xe=Symbol("render graph owner capture"),qe=Symbol("render graph effect pixel"),Te=`
bool tileDue(vec2 pixel, ivec3 tiles, ivec4 cycle) {
  if (cycle.w <= 0) return false;
  ivec2 tile = ivec2(pixel) / tiles.xy;
  int index = tile.y * tiles.z + tile.x, period = cycle.x;
  int offset = ((index % period) * cycle.y) % period;
  return (cycle.z + period - offset) % period < cycle.w;
}
`;function ze(o,h){return o?{cycle:[o.every,o.step,(o.head-o.phase+o.every)%o.every,o.span],tiles:[...o.size,Math.ceil(h/o.size[0])]}:{cycle:[1,0,0,0],tiles:[1,1,1]}}const Oe=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_input, u_mask, u_owner, u_selected, u_depth, u_history, u_auxMask;
uniform highp sampler2D u_source;
uniform highp sampler2D u_rows, u_schedulePalette;
uniform bool u_scheduleIndexed, u_addressLinear;
uniform ivec2 u_addressEdges;
uniform vec4 u_windowCrop, u_windowDest, u_windowLine, u_windowInk;
uniform float u_windowBorder, u_windowLeader;
uniform bool u_windowLinear, u_windowHasSourceMask;
uniform highp sampler3D u_cube;
uniform vec2 u_size, u_passSize, u_offset, u_amplitude;
uniform bool u_packedDepth, u_depthMask, u_depthInvert, u_background, u_displayMask, u_budgetLinear;
uniform vec3 u_depthWindow;
uniform int u_operation;
uniform int u_effectProbe;
uniform vec2 u_effectPoint;
uniform bool u_hasMask, u_hasSelect, u_hasRect, u_invert, u_layer, u_linear, u_add, u_enabled;
uniform float u_opacity, u_feather, u_line, u_frequency, u_phase, u_cubeSize;
uniform bool u_reflectX;
uniform vec4 u_rect, u_layerDest;
uniform ivec4 u_layerRegion;
uniform bool u_layerTopDown;
uniform bool u_layerProjected;
uniform vec3 u_chartOrigin, u_chartU, u_chartV, u_chartNormal;
uniform vec4 u_chartBounds;
uniform float u_chartReach;
uniform vec3 u_volumeAt, u_extent, u_eye;
uniform vec2 u_depthRange, u_projectionScale;
uniform mat4 u_view;
uniform bool u_volume, u_ortho, u_captureHistory, u_hasHistory, u_hold, u_hasAuxMask, u_hasFlow;
uniform float u_volumeFeather, u_decay;
uniform vec2 u_feedbackPivot, u_feedbackTransform, u_threshold;
uniform float u_blockSize, u_gain;
uniform bool u_feedbackLinear, u_hasThreshold;
uniform bool u_scanlines, u_rejectDepth, u_hasDepth, u_isolated, u_over, u_wrap;
uniform bool u_rawMotion, u_motionPerFrame, u_needsRawMotion, u_blockMemory, u_hasBlockHold;
uniform sampler2D u_blockHold;
uniform vec4 u_blockRect;
uniform ivec4 u_blockCycle;
uniform ivec3 u_blockTiles;
uniform float u_depthThreshold;
uniform vec2 u_flowScale, u_flowVelocity, u_flowBlock;
uniform float u_smearElapsed;
out vec4 color;

${we}
${Ge}
${Te}

float depthAt(vec2 pixel) {
  ivec2 size = textureSize(u_depth, 0);
  ivec2 site = min(ivec2(pixel / u_size * vec2(size)), size - 1);
  vec4 value=texelFetch(u_depth, ivec2(site.x, size.y - 1 - site.y), 0);
  return u_packedDepth ? (value.a<.5 ? 1.0 : dot(round(value.rgb*255.0),vec3(1.0,256.0,65536.0))/16777215.0) : value.r;
}

vec3 worldAt(vec2 pixel, float depth) {
  ivec2 size = textureSize(u_depth, 0);
  ivec2 site = min(ivec2(pixel / u_size * vec2(size)), size - 1);
  vec2 uv = (vec2(site) + .5) / vec2(size);
  vec2 plane = (uv * vec2(2.0, -2.0) + vec2(-1.0, 1.0)) * u_projectionScale;
  vec3 local = vec3(plane * (u_ortho ? 1.0 : depth), -depth);
  return u_eye + vec3(dot(u_view[0].xyz, local), dot(u_view[1].xyz, local), dot(u_view[2].xyz, local));
}

int projectedCellAt(vec2 pixel, out ivec2 cell) {
  if (!u_hasDepth) return 0;
  float normalized = depthAt(pixel);
  if (normalized >= 1.0) return 0;
  vec3 offset = worldAt(pixel, mix(u_depthRange.x, u_depthRange.y, normalized)) - u_chartOrigin;
  if (abs(dot(offset, u_chartNormal)) > u_chartReach) return 1;
  vec2 uv = (vec2(dot(offset, u_chartU), dot(offset, u_chartV)) - u_chartBounds.xy) /
    (u_chartBounds.zw - u_chartBounds.xy);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThanEqual(uv, vec2(1.0)))) return 2;
  cell = min(ivec2(uv * vec2(u_layerRegion.zw)), u_layerRegion.zw - 1);
  return 3;
}

vec4 projectedTexel(ivec2 cell) {
  return layerTexel(u_source, u_layerRegion.xy + cell,
    textureSize(u_source, 0), u_layerTopDown);
}

vec4 projectedLayerAt(vec2 pixel) {
  ivec2 cell;
  return projectedCellAt(pixel, cell) == 3 ? projectedTexel(cell) : vec4(0.0);
}

${Fe}

vec4 addressedColor(ivec2 site, ivec2 size) {
  int x = addressAxis(site.x, size.x, u_addressEdges.x);
  int y = addressAxis(site.y, size.y, u_addressEdges.y);
  return x < 0 || y < 0 ? vec4(0.0) : texelFetch(u_source, ivec2(x, size.y - 1 - y), 0);
}

vec4 textureAddress(vec2 uv) {
  ivec2 size = textureSize(u_source, 0);
  vec2 at = uv * vec2(size);
  if (!u_addressLinear) return addressedColor(ivec2(floor(at)), size);
  at -= .5;
  ivec2 p = ivec2(floor(at));
  vec2 f = fract(at);
  return mix(mix(addressedColor(p, size), addressedColor(p + ivec2(1, 0), size), f.x),
    mix(addressedColor(p + ivec2(0, 1), size), addressedColor(p + ivec2(1), size), f.x), f.y);
}

vec4 windowTap(ivec2 site, ivec2 size) {
  site = clamp(site, ivec2(0), size - 1);
  site.y = size.y - 1 - site.y;
  vec4 sampleColor = texelFetch(u_source, site, 0);
  return u_windowHasSourceMask ? sampleColor * texelFetch(u_auxMask, site, 0).r : sampleColor;
}

vec4 windowPixel(vec2 pixel) {
  vec2 local = pixel - u_windowDest.xy;
  if (all(greaterThanEqual(local, vec2(0.0))) && all(lessThan(local, u_windowDest.zw))) {
    vec2 edges = min(local, u_windowDest.zw - local);
    if (min(edges.x, edges.y) < u_windowBorder) return u_windowInk;
    ivec2 size = textureSize(u_source, 0);
    if (!u_windowLinear) {
      if (any(lessThanEqual(u_windowCrop.xy + u_windowCrop.zw, vec2(0.0))) ||
          any(greaterThanEqual(u_windowCrop.xy, vec2(size)))) return vec4(0.0);
      ivec2 donor = ivec2(u_windowCrop.xy) + (2 * ivec2(local) + 1) * ivec2(u_windowCrop.zw) / (2 * ivec2(u_windowDest.zw));
      return any(lessThan(donor, ivec2(0))) || any(greaterThanEqual(donor, size)) ? vec4(0.0) : windowTap(donor, size);
    }
    vec2 at = u_windowCrop.xy + local * u_windowCrop.zw / u_windowDest.zw;
    if (any(lessThan(at, vec2(0.0))) || any(greaterThanEqual(at, vec2(size)))) return vec4(0.0);
    at -= .5;
    ivec2 p = ivec2(floor(at));
    vec2 f = fract(at);
    return mix(mix(windowTap(p, size), windowTap(p + ivec2(1, 0), size), f.x),
      mix(windowTap(p + ivec2(0, 1), size), windowTap(p + ivec2(1), size), f.x), f.y);
  }
  if (u_windowLeader > 0.0) {
    vec2 line = u_windowLine.zw - u_windowLine.xy;
    vec2 from = pixel - u_windowLine.xy;
    vec2 delta = from - line * clamp(dot(from, line) / dot(line, line), 0.0, 1.0);
    if (dot(delta, delta) <= u_windowLeader * u_windowLeader * .25) return u_windowInk;
  }
  return vec4(0.0);
}

void main() {
  ivec2 pos = ivec2(gl_FragCoord.xy);
  vec2 pixel = vec2(gl_FragCoord.x, u_passSize.y - gl_FragCoord.y) * u_size / u_passSize;
  if (u_effectProbe != 0) pixel = u_effectPoint;
  if (u_effectProbe == 1) { color = layerAt(u_owner, pixel, u_size, false, false); return; }
  vec4 inputColor = layerAt(u_input, pixel, u_size, false, false);
  if (u_operation == 0) { color = inputColor; return; }
  if (u_isolated) inputColor = vec4(0.0);
  float weight = u_hasMask ? layerAt(u_mask, pixel, u_size, false, false).r : 1.0;
  float chosen = 1.0;
  if (u_hasSelect) {
    vec3 encoded = layerAt(u_owner, pixel, u_size, false, false).rgb;
    ivec3 bytes = ivec3(floor(encoded * 255.0 + 0.5));
    int id = bytes.r + bytes.g * 256 + bytes.b * 65536;
    int rowWidth = textureSize(u_selected, 0).x;
    chosen = texelFetch(u_selected, ivec2(id % rowWidth, id / rowWidth), 0).r;
    weight *= chosen;
  }
  if (u_depthMask) {
    float n = u_hasDepth ? depthAt(pixel) : 1.0;
    float z = mix(u_depthRange.x, u_depthRange.y, n);
    float edge = min(z - u_depthWindow.x, u_depthWindow.y - z);
    float a = u_depthWindow.z > 0.0 ? clamp(edge / u_depthWindow.z, 0.0, 1.0) : step(0.0, edge);
    weight *= n >= 1.0 ? (u_background ? 1.0 : 0.0) : (u_depthInvert ? 1.0 - a : a);
  }
  if (u_effectProbe == 2) {
    ivec2 cell = ivec2(0);
    int status = u_layerProjected ? projectedCellAt(pixel, cell) : 0;
    float alpha = u_layerProjected ? (status == 3 ? projectedTexel(cell).a : 0.0) :
      guidedLayerAt(u_source, pixel, u_size, u_layerDest, u_layerRegion, u_layerTopDown, u_linear).a;
    if (!u_layerProjected) cell.x = int(round(weight * u_opacity * 255.0));
    color = vec4(vec2(cell), float(status + (chosen > 0.0 ? 4 : 0)), alpha * weight * u_opacity * 255.0) / 255.0;
    return;
  }
  if (u_operation == 1) {
    if (u_layer) weight *= guidedLayerAt(u_source, pixel, u_size, u_layerDest, u_layerRegion, u_layerTopDown, u_linear).a;
    if (u_volume) {
      float norm = depthAt(pixel);
      if (norm >= 1.0) weight = 0.0;
      else {
        float depth = mix(u_depthRange.x, u_depthRange.y, norm);
        vec3 position = worldAt(pixel, depth);
        float d = length((position - u_volumeAt) / u_extent);
        weight *= u_volumeFeather > 0.0 ? clamp((1.0 - d) / u_volumeFeather, 0.0, 1.0) : step(d, 1.0);
      }
    }
    if (u_hasRect) {
      vec2 edges = min(pixel - u_rect.xy, u_rect.xy + u_rect.zw - pixel);
      float edge = min(edges.x, edges.y);
      weight *= u_feather > 0.0 ? clamp(edge / u_feather, 0.0, 1.0) : step(0.0, edge);
    }
    color = vec4(u_enabled ? (u_invert ? 1.0 - weight : weight) * u_opacity : 0.0);
    return;
  }
  if (u_operation == 17) {
    ivec2 site = ivec2(pixel), size = ivec2(u_size);
    ivec4 row = ivec4(texelFetch(u_rows, ivec2(0, site.y), 0));
    ivec2 state = ivec2(texelFetch(u_rows, ivec2(1, site.y), 0).xy);
    ivec2 local = site - ivec2(0, state.x);
    ivec2 donor = (local / row.zw) * row.zw + ivec2(0, state.x) + row.xy;
    if (u_wrap) donor = ivec2(mod(vec2(donor), u_size));
    vec4 scheduled = vec4(0.0);
    if (all(greaterThanEqual(donor, ivec2(0))) && all(lessThan(donor, size))) {
      ivec2 extent = textureSize(u_source, 0);
      ivec2 at = ((2 * donor + 1) * extent) / (2 * size);
      if (!u_scheduleIndexed) at.y = extent.y - 1 - at.y;
      scheduled = texelFetch(u_source, at, 0);
      if (u_scheduleIndexed) {
        int slot = int(floor(scheduled.r * 255.0 + 0.5));
        int coverage = int(floor(scheduled.a * 255.0 + 0.5));
        ivec4 swatch = ivec4(floor(texelFetch(u_schedulePalette, ivec2(slot, state.y), 0) * 255.0 + 0.5));
        int alpha = (coverage * swatch.a + 127) / 255;
        scheduled = vec4(vec3((swatch.rgb * alpha + 127) / 255), float(alpha)) / 255.0;
      }
    }
    weight *= u_opacity;
    if (u_over) {
      scheduled *= weight;
      color = scheduled + inputColor * (1.0 - scheduled.a);
    } else color = mix(inputColor, scheduled, weight);
    color = floor(color * 255.0 + .50001) / 255.0;
    return;
  }
  if (u_operation == 18) {
    vec3 uv = texelFetch(u_rows, ivec2(pixel), 0).rgb;
    vec4 addressed = uv.z > 0.0 ? textureAddress(uv.xy) * uv.z : vec4(0.0);
    weight *= u_opacity;
    if (u_over) {
      addressed *= weight;
      color = addressed + inputColor * (1.0 - addressed.a);
    } else color = mix(inputColor, addressed, weight);
    color = floor(color * 255.0 + .50001) / 255.0;
    return;
  }
  if (u_operation == 6) {
    vec4 previous = u_hasHistory ? layerAt(u_history, pixel, u_size, false, u_budgetLinear) : vec4(0.0);
    if (u_captureHistory) {
      vec4 fresh = inputColor * weight;
      color = u_hold && previous.a > 0.0 ? previous :
        min(vec4(1.0), fresh + floor(previous * u_decay * (1.0 - fresh.a) * 255.0 + .00001) / 255.0);
    } else {
      vec4 sampleColor = previous * (chosen * u_opacity);
      color = sampleColor + inputColor * (1.0 - sampleColor.a);
    }
    return;
  }
  if (u_operation == 7) {
    if (u_captureHistory) {
      vec4 previous = vec4(0.0);
      if (u_hasHistory) {
        vec2 local = pixel - u_feedbackPivot;
        float c = u_feedbackTransform.x, s = u_feedbackTransform.y;
        vec2 field = u_blockSize > 0.0 ? (floor(pixel / u_blockSize) + .5) * u_blockSize : pixel;
        vec2 sampleAt = u_feedbackPivot + vec2(c * local.x + s * local.y, -s * local.x + c * local.y)
          - u_offset - u_amplitude * sin(field.yx * u_frequency + u_phase);
        if (all(greaterThanEqual(sampleAt, vec2(0.0))) && all(lessThan(sampleAt, u_size)))
          previous = layerAt(u_history, sampleAt, u_size, false, u_feedbackLinear);
      }
      vec4 fresh = u_layer ? guidedLayerAt(u_source, pixel, u_size, u_layerDest, u_layerRegion, u_layerTopDown, u_linear)
        : layerAt(u_source, pixel, u_size, false, false);
      float gain = weight * u_gain;
      if (u_hasThreshold && fresh.a > 0.0) {
        float amount = max(fresh.r, max(fresh.g, fresh.b)) / fresh.a;
        gain *= clamp((amount - u_threshold.x) / (u_threshold.y - u_threshold.x), 0.0, 1.0);
      }
      fresh *= gain;
      color = min(vec4(1.0), fresh + floor(previous * u_decay * (1.0 - fresh.a) * 255.0 + .00001) / 255.0);
    } else {
      vec4 signal = layerAt(u_history, pixel, u_size, false, u_budgetLinear) * u_opacity * (u_displayMask ? weight : 1.0);
      color.a = signal.a + inputColor.a * (1.0 - signal.a);
      color.rgb = min(vec3(color.a), signal.rgb + inputColor.rgb * (u_add ? 1.0 : 1.0 - signal.a));
    }
    return;
  }
  if (u_operation == 14) {
    if (u_captureHistory) {
      color = inputColor * chosen;
    } else {
      vec4 donor = layerAt(u_history, pixel, u_size, false, u_budgetLinear);
      if (u_hasAuxMask) weight *= layerAt(u_auxMask, pixel, u_size, false, false).r;
      color = u_hasSelect && donor.a <= 0.0 ? inputColor : mix(inputColor, donor, weight * u_opacity);
    }
    return;
  }
  if (u_operation == 15) {
    color = inputColor;
    if (!u_hasHistory) return;
    vec2 origin = u_blockMemory ? u_blockRect.xy : vec2(0.0);
    vec2 edge = u_blockMemory ? u_blockRect.zw : u_size;
    if (any(lessThan(pixel, origin)) || any(greaterThanEqual(pixel, edge))) return;
    if (u_blockMemory && tileDue(pixel - origin, u_blockTiles, u_blockCycle)) return;
    vec2 block = origin + floor((pixel - origin) / u_flowBlock) * u_flowBlock;
    vec2 center = block + min(u_flowBlock, edge - block) * .5;
    vec2 maskPixel = u_blockMemory ? center : pixel;
    float keep = u_hasAuxMask ? 1.0 - layerAt(u_auxMask, maskPixel, u_size, false, false).r : 1.0;
    if (keep <= 0.0) return;
    bool held = u_blockMemory && u_hasBlockHold && layerAt(u_blockHold, center, u_size, false, false).r > .5;
    float amount = keep;
    vec2 donor = pixel;
    if (!held) {
      if (u_decay <= 0.0 || (u_needsRawMotion && !u_hasFlow)) return;
      vec2 offset = u_flowVelocity * u_smearElapsed;
      amount *= u_decay;
      if (u_hasFlow) {
        vec4 flow = layerAt(u_source, center, u_size, u_rawMotion, false);
        if (flow.a <= 0.0 || flow.b <= 0.0) return;
        if (u_rawMotion) {
          offset += flow.rg * u_flowScale * (u_motionPerFrame ? 1.0 : u_smearElapsed);
        } else {
          vec2 bytes = floor(flow.rg / flow.a * 255.0 + .5);
          vec2 velocity = u_flowVelocity + max(vec2(-1.0), (bytes - 128.0) / 127.0) * u_flowScale;
          offset = velocity * u_smearElapsed;
        }
        amount *= flow.b;
      }
      donor -= offset;
      if (any(lessThan(donor, origin)) || any(greaterThanEqual(donor, edge))) return;
    }
    vec2 site = u_captureHistory ? donor : pixel;
    if (u_blockMemory) {
      vec2 scale = vec2(textureSize(u_history, 0)) / u_size;
      vec2 first = ceil(origin * scale - .5) + .5;
      vec2 last = ceil(edge * scale - .5) - .5;
      if (any(greaterThan(first, last))) return;
      site = clamp(site * scale, first, last) / scale;
    }
    vec4 old = layerAt(u_history, site, u_size, false, u_budgetLinear);
    if (u_captureHistory) {
      vec4 delta = (old - inputColor) * (amount * 255.0);
      color = inputColor + sign(delta) * floor(abs(delta) + .00001) / 255.0;
    } else color = floor(mix(inputColor, old, weight * u_opacity) * 255.0 + .50001) / 255.0;
    return;
  }
  if (u_operation == 16) {
    vec4 bank = layerAt(u_history, pixel, u_size, false, u_budgetLinear);
    color = floor(mix(inputColor, bank, weight * u_opacity) * 255.0 + .50001) / 255.0;
    return;
  }
  weight *= u_opacity;
  color = inputColor;
  if (weight <= 0.0) return;
  if (u_operation == 19) {
    vec2 center = vec2(pos.x, int(u_passSize.y) - 1 - pos.y) + .5;
    vec4 overlay = windowPixel(center) * weight;
    color = floor((overlay + inputColor * (1.0 - overlay.a)) * 255.0 + .50001) / 255.0;
  } else if (u_operation == 2) {
    if (inputColor.a <= 0.0) return;
    vec3 lookup = (clamp(inputColor.rgb / inputColor.a, 0.0, 1.0) * (u_cubeSize - 1.0) + 0.5) / u_cubeSize;
    color.rgb = mix(inputColor.rgb, texture(u_cube, lookup).rgb * inputColor.a, weight);
  } else if (u_operation == 5) {
    vec4 over = u_layerProjected ? projectedLayerAt(pixel) :
      u_layer ? guidedLayerAt(u_source, pixel, u_size, u_layerDest, u_layerRegion, u_layerTopDown, u_linear) :
        layerAt(u_source, pixel, u_size, false, false);
    over *= weight;
    color.a = over.a + inputColor.a * (1.0 - over.a);
    color.rgb = min(vec3(color.a), over.rgb + inputColor.rgb * (u_add ? 1.0 : 1.0 - over.a));
  } else {
    vec2 sourcePixel = pixel;
    vec3 tint = vec3(0.0);
    if (u_operation == 3) {
      if (u_reflectX) sourcePixel.x = 2.0 * u_line - sourcePixel.x;
      else sourcePixel.y = 2.0 * u_line - sourcePixel.y;
    } else {
      if (u_scanlines) {
        vec4 transform = texelFetch(u_rows, ivec2(0, int(pixel.y)), 0);
        vec4 signal = texelFetch(u_rows, ivec2(1, int(pixel.y)), 0);
        if (signal.a < 0.0) {
          if (!u_over) color = inputColor * (1.0 - weight);
          return;
        }
        if (signal.a > 0.0) sourcePixel.y = signal.a - 0.5;
        vec2 pivot = u_size * 0.5;
        sourcePixel = (sourcePixel - pivot) * transform.zw + pivot + transform.xy;
        tint = signal.rgb / 255.0;
      }
      sourcePixel += u_offset + u_amplitude * sin(pixel.yx * u_frequency + u_phase);
      if (u_wrap) sourcePixel = mod(sourcePixel, u_size);
    }
    if (!(all(greaterThanEqual(sourcePixel, vec2(0.0))) && all(lessThan(sourcePixel, u_size)))) return;
    if (u_rejectDepth) {
      if (!u_hasDepth) return;
      float a = depthAt(pixel), b = depthAt(floor(sourcePixel) + 0.5);
      bool aSky = a >= 1.0, bSky = b >= 1.0;
      if (aSky != bSky || (!aSky && abs(a - b) * (u_depthRange.y - u_depthRange.x) > u_depthThreshold)) return;
    }
    vec4 sampled = layerAt(u_source, sourcePixel, u_size, false, false);
    sampled.rgb = clamp(sampled.rgb + tint * sampled.a, vec3(0.0), vec3(sampled.a));
    if (u_over) {
      sampled *= weight;
      color = sampled + inputColor * (1.0 - sampled.a);
    } else color = mix(inputColor, sampled, weight);
  }
}`,We=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_current, u_previous, u_pulse, u_masks[8];
uniform vec2 u_size, u_work;
uniform bool u_first, u_hasPulse;
uniform int u_rules, u_masked[8];
uniform vec4 u_rects[8];
uniform ivec4 u_cycle;
uniform ivec3 u_tiles;
out vec4 color;
${we}
${Te}

bool inside(vec2 p, vec4 rect) {
  return all(greaterThanEqual(p, rect.xy)) && all(lessThan(p, rect.xy + rect.zw));
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, u_work.y - gl_FragCoord.y) * u_size / u_work;
  vec4 fresh = layerAt(u_current, pixel, u_size, false, false);
  if (u_first) { color = fresh; return; }
  float weight = u_hasPulse ? layerAt(u_pulse, pixel, u_size, false, false).r : 0.0;
  if (tileDue(pixel, u_tiles, u_cycle)) weight = 1.0;
  ${Array.from({length:8},(o,h)=>`
  if (u_rules > ${h} && weight < 1.0 && inside(pixel, u_rects[${h}]))
    weight = max(weight, u_masked[${h}] != 0 ? layerAt(u_masks[${h}], pixel, u_size, false, false).r : 1.0);`).join("")}
  vec4 old = layerAt(u_previous, pixel, u_size, false, false);
  color = floor(mix(old, fresh, weight) * 255.0 + .50001) / 255.0;
}`;function Je(o,{api:h,program:Q,resources:O,target:H,textureUnit:i,fullscreen:D,maxSize:U,drawLighting:ge}){const L=Q(Oe),a=H(),Z=O.texture(),ee=O.texture(),ke=O.texture(),Ee=O.texture(),ne=O.allocate("Texture"),oe=[],re=[],_e=O.texture(),Re=Ie(o,O,i,6,11),Ae=He(o,{program:Q,target:H,textureUnit:i,fullscreen:D}),de=h.history({release:f=>re.push(f),releaseAge:f=>f.dispose()});let fe,te,pe,Y;o.activeTexture(o.TEXTURE4),o.bindTexture(o.TEXTURE_3D,ne),o.texParameteri(o.TEXTURE_3D,o.TEXTURE_MIN_FILTER,o.LINEAR),o.texParameteri(o.TEXTURE_3D,o.TEXTURE_MAG_FILTER,o.LINEAR);for(const f of[o.TEXTURE_WRAP_S,o.TEXTURE_WRAP_T,o.TEXTURE_WRAP_R])o.texParameteri(o.TEXTURE_3D,f,o.CLAMP_TO_EDGE);o.texImage3D(o.TEXTURE_3D,0,o.RGBA8,1,1,1,0,o.RGBA,o.UNSIGNED_BYTE,new Uint8Array(4)),o.activeTexture(o.TEXTURE0);function De(f,c,n,r){const t=n*r,C=new Uint8Array(t*4);return Object.fromEntries([...f.captures].map(([W,S])=>{o.bindFramebuffer(o.READ_FRAMEBUFFER,c.get(W).framebuffer),o.readBuffer(o.COLOR_ATTACHMENT0),o.readPixels(0,0,n,r,o.RGBA,o.UNSIGNED_BYTE,C);const T=S==="mask"?1:4,g=new Uint8Array(t*T);for(let m=0,G=0;m<r;m++)for(let N=0;N<n;N++,G++){const z=((r-1-m)*n+N)*4;if(S==="mask")g[G]=C[z];else{const _=C[z+3];if(g[G*4+3]=_,_)for(let p=0;p<3;p++)g[G*4+p]=Math.min(255,Math.round(255*C[z+p]/_))}}return[W,{kind:S,width:n,height:r,channels:T,data:g}]}))}function Se(f,c,n,{width:r,height:t},C,W){pe??=Q(We),o.activeTexture(o.TEXTURE0);const S=re.pop()??H();S.resize(r,t),i(0,c.textures[0]),i(1,(f.value??c).textures[0]),i(10,(n.get(f.pulse)??c).textures[0]);const T=new Int32Array(8),g=new Int32Array(8),m=new Float32Array(32);for(let z=0;z<T.length;z++){const _=f.regions[z],p=n.get(_?.mask);T[z]=z+2,i(T[z],(p??c).textures[0]),g[z]=+!!p,m.set(_?.rect??[0,0,C,W],z*4)}const{cycle:G,tiles:N}=ze(f.grid,C);return D(pe,S.framebuffer,r,t,{u_current:0,u_previous:1,u_pulse:10,u_masks:T,u_size:[C,W],u_work:[r,t],u_first:f.first,u_hasPulse:!!f.pulse,u_rules:f.regions.length,u_masked:g,u_rects:m,u_cycle:G,u_tiles:N}),S}function Ce(f,c,n,r,t,C,W){if(n.captures.size*r*t>4194304)throw new RangeError("WebGL render graph capture exceeds its readback budget");const S=h.resources?.(n,r,t),T=c.interfaceTime??c.time??f.lookSnapshot?.time??0,g=c.effectPixel,m=g&&h.effectProbe(f,g,r,t,T,"webgl"),G=m&&new Uint8Array(4),N=m&&g.map(u=>u+.5);m&&(Y??=H(),Y.resize(1,1));function z(u,e,v){return o.bindFramebuffer(o.READ_FRAMEBUFFER,u),o.readBuffer(o.COLOR_ATTACHMENT0),o.readPixels(e,v,1,1,o.RGBA,o.UNSIGNED_BYTE,G),Array.from(G)}a.resize(r,t);let _,p,I,K;W(f,{...c,...n.needsCamera&&je(c,u=>{p=u}),...n.needsDepth&&{[be](u,e,v){I=e,K=v.depthRange,c[be]?.(u,e,v)}},[Xe]:n.needsOwner?Object.assign((u,e,v,R)=>{_={world:u,texture:e,depth:v,view:R}},{depth:n.needsDepth}):void 0},r,t,a.framebuffer),_?.depth&&(I=_.depth,K=_.view.depthRange),C||(o.canvas.width!==r&&(o.canvas.width=r),o.canvas.height!==t&&(o.canvas.height=t));for(const u of[o.BLEND,o.DEPTH_TEST,o.CULL_FACE,o.SCISSOR_TEST,o.STENCIL_TEST])o.disable(u);o.colorMask(!0,!0,!0,!0),o.activeTexture(o.TEXTURE4),o.bindTexture(o.TEXTURE_3D,ne);const x=new Map([["scene",a]]),he=oe.slice(),ie=new Map;if(m&&_){i(3,_.texture),D(L,Y.framebuffer,1,1,{u_effectProbe:1,u_effectPoint:N,u_owner:3,u_cube:4,u_size:[r,t],u_passSize:[1,1]});const[u,e,v]=z(Y.framebuffer,0,0);m.setReceiver(_.world,u+256*e+65536*v)}const ue=de.begin(n,{source:c.renderHistoryKey??f,w:r,h:t,time:T,camera:p,reset:c.resetRenderHistory});let ae=!1;if(n.passes.some(u=>u.enabled&&u.effect)&&_){const u=h.ownerGroups(_.world),e=Math.min(2048,U),v=Math.ceil(u.length/e),R=new Uint8Array(e*v*4);for(let s=0;s<u.length;s++)R[s*4]=u[s]&255,R[s*4+1]=u[s]>>>8&255,R[s*4+2]=u[s]>>>16&255,R[s*4+3]=u[s]>>>24;i(9,_e),o.texImage2D(o.TEXTURE_2D,0,o.RGBA8,e,v,0,o.RGBA,o.UNSIGNED_BYTE,R),ae=!0}let ve;for(const[u,e]of n.passes.entries()){const v=x.get(e.input)??a,R=m?.effect(e);if(R&&!e.enabled&&m.note(e,R),(!e.enabled||!_&&(e.type==="history"||(e.type==="frameAge"||e.bank)&&e.select))&&e.type!=="mask")x.set(e.id,v);else{const s=he.pop()??H();oe.includes(s)||oe.push(s),s.resize(r,t);const B=e.type==="feedback",$=e.type==="motionSmear",A=B||$||e.type==="history"?ue(e):null,V=e.motion&&h.motionRaster(e,c.renderGraphInputs,r,t),se=x.get(e.mask),X=e.type==="grade"&&h.cube(e),d=e.enabled&&e.layer&&(!B||A.capture)&&h.layer(e,r,t,f,T,p,o,c.time,c.renderGraphInputs,ge),M=e.window&&e.opacity&&h.windowFrame(e.window,{world:f,time:T,sceneTime:c.time,width:r,height:t,camera:p}),ye=M&&x.get(e.window.sourceMask),me=h.rowTable(e.rows,r,t,T,e.rowEdits),J=e.schedule&&h.scheduleTable(e.schedule,r,t,T),q=e.indices!==void 0&&h.indexedSchedule(e,c.renderGraphInputs,J),j=e.enabled&&_&&e.select&&JSON.stringify(e.select),Be=e.opacity*(e.layer&&!B?d?.opacity??0:1);if(d?.gpu)i(1,d.gpu.texture);else if(d){if(d.w>U||d.h>U)throw new RangeError("Render graph layer exceeds the WebGL texture size limit");i(1,ee),o.texImage2D(o.TEXTURE_2D,0,o.RGBA8,d.w,d.h,0,o.RGBA,o.UNSIGNED_BYTE,d.data)}else if(q){if(q.w>U||q.h>U)throw new RangeError("Raster schedule indices exceed the WebGL texture size limit");i(1,ee),o.texImage2D(o.TEXTURE_2D,0,o.RGBA8,q.w,q.h,0,o.RGBA,o.UNSIGNED_BYTE,q.data),i(10,Ee);const l=J.paletteSize;o.texImage2D(o.TEXTURE_2D,0,o.RGBA8,l,J.paletteData.length/(l*4),0,o.RGBA,o.UNSIGNED_BYTE,J.paletteData)}else V?(i(1,ee),o.texImage2D(o.TEXTURE_2D,0,o.RGBA32F,r,t,0,o.RGBA,o.FLOAT,V)):i(1,(x.get(M?.source??e.source??e.field)??a).textures[0]);if(X&&X!==fe&&(o.activeTexture(o.TEXTURE4),o.texImage3D(o.TEXTURE_3D,0,o.RGBA8,X.size,X.size,X.size,0,o.RGBA,o.UNSIGNED_BYTE,X.data),fe=X),j&&j!==ve){if(!ie.has(j)){const y=h.selection(_.world,e.select),w=Math.min(2048,U),E=Math.ceil(y.length/w),b=new Uint8Array(w*E);b.set(y),ie.set(j,{width:w,height:E,data:b})}const{width:l,height:k,data:P}=ie.get(j);i(5,Z),o.texImage2D(o.TEXTURE_2D,0,o.R8,l,k,0,o.RED,o.UNSIGNED_BYTE,P),ve=j}i(0,v.textures[0]),i(2,(se??a).textures[0]),i(3,_?.texture??a.textures[0]),i(5,j?Z:a.textures[0]),i(6,I??a.textures[0]);const xe=e.address&&h.addressRaster(e,c.renderGraphInputs,r,t),le=xe||(J?.registers??me);i(8,le?ke:(ye??a).textures[0]),le&&o.texImage2D(o.TEXTURE_2D,0,o.RGBA32F,xe?r:2,t,0,o.RGBA,o.FLOAT,le);const F={...Re(d,_?.depth&&{texture:I,range:K},I??a.textures[0]),u_input:0,u_source:1,u_mask:2,u_owner:3,u_cube:4,u_selected:5,u_size:[r,t],u_passSize:[r,t],u_effectProbe:0,u_operation:e.window&&!M?0:e.operation,...M&&{u_windowCrop:M.crop,u_windowDest:M.dest,u_windowLine:M.line,u_windowInk:M.ink?.rgba.map(l=>l/255)??[0,0,0,0],u_windowBorder:M.ink?.border??0,u_windowLeader:M.leader,u_windowLinear:M.linear,u_windowHasSourceMask:!!ye,u_auxMask:8},u_opacity:Be,u_enabled:e.enabled,u_hasMask:!!se,u_hasSelect:!!j,u_hasGroups:ae,u_packedDepth:!!_?.depth,u_depthMask:!!e.depth,u_depthInvert:e.depth?.invert??!1,u_background:e.depth?.background??!1,u_depthWindow:e.depth?[e.depth.near,e.depth.far,e.depth.feather]:[0,1,0],u_displayMask:e.displayMask??!1,u_budgetLinear:e.budget?.filter==="linear",u_hasRect:!!e.rect,...e.rect&&{u_rect:e.rect,u_feather:e.feather},u_invert:e.invert??!1,u_cubeSize:X?.size??1,u_depth:6,u_history:7,u_blockHold:0,u_volume:!!(e.volume&&I&&p),u_layerProjected:!!(e.projection&&d),u_rows:8,u_scanlines:!!me,u_isolated:e.isolated??!1,u_wrap:e.schedule?.wrap??e.wrap??!1,u_over:e.blend==="over",u_addressLinear:e.address?.filter==="linear",u_addressEdges:e.address?.edges??[0,0],u_scheduleIndexed:!!q,u_schedulePalette:q?10:0,u_rejectDepth:e.depthThreshold!==void 0,u_hasDepth:!!(I&&(!e.projection||p)),u_depthThreshold:e.depthThreshold??0,u_depthRange:K??[0,1],...(e.volume||e.projection)&&I&&p&&{u_eye:p.eye,u_view:p.view,u_projectionScale:[p.tangent*p.aspect,p.tangent],u_ortho:p.ortho},...e.volume&&{u_volumeAt:e.volume.at,u_extent:e.volume.extent,u_volumeFeather:e.volume.feather},...e.projection&&{u_chartOrigin:e.projection.origin,u_chartU:e.projection.u,u_chartV:e.projection.v,u_chartNormal:e.projection.normal,u_chartBounds:e.projection.bounds,u_chartReach:e.projection.reach},u_layer:!!d,...d&&{u_layerDest:d.dest,u_layerTopDown:!d.gpu,u_layerRegion:d.gpu?.region??[0,0,d.w,d.h]},u_linear:d?.filter==="linear",u_add:(B?e.blend:d?.blend??e.blend)==="add",u_reflectX:e.axis==="x",u_line:e.line??(e.axis==="x"?r:t)*.5,...e.offset&&{u_offset:e.offset,u_amplitude:e.amplitude,u_frequency:2*Math.PI/e.period,u_phase:2*Math.PI*((e.phase+T*e.rate)%1)}};if(R&&e.enabled)if(d){D(L,Y.framebuffer,1,1,{...F,u_effectProbe:2,u_effectPoint:N,u_passSize:[1,1]});const[l,k,P,y]=z(Y.framebuffer,0,0);m.note(e,R,{selected:!!(P&4),status:P&3,cell:[l,k],alpha:y,gate:R.kind==="particles"?l/255:void 0,raster:d,camera:p})}else m.note(e,R);if(e.effect)i(9,ae?_e:a.textures[0]),Ae(e,S.passes[u],s,F,r,t,T,v.textures[0]);else if(e.bank){const l=ue(e),k=l.capture?Se(l,x.get(e.source),x,S.passes[u],r,t):l.value;l.save(k),i(0,v.textures[0]),i(2,(se??a).textures[0]),i(3,_?.texture??a.textures[0]),i(5,j?Z:a.textures[0]),i(6,I??a.textures[0]),i(7,k.textures[0]),D(L,s.framebuffer,r,t,F)}else if(e.type==="frameAge"){const l=ue(e);if(l.capture){const y=S.passes[u];o.activeTexture(o.TEXTURE0);const w=l.spare??H();w.resize(y.width,y.height),i(0,x.get(e.source).textures[0]),i(7,a.textures[0]),D(L,w.framebuffer,y.width,y.height,{...F,u_passSize:[y.width,y.height],u_captureHistory:!0,u_hasMask:!1,u_depthMask:!1,u_hasAuxMask:!1,u_auxMask:8}),l.save(w)}const k=e.regions.flatMap(y=>{const w=l.sample(y);return w?[{stamp:w,mask:x.get(y.mask)}]:[]});k.length>1&&(o.activeTexture(o.TEXTURE0),te??=H(),te.resize(r,t));let P=v;for(const[y,{stamp:w,mask:E}]of k.entries()){const b=(k.length-y)%2?s:te;i(0,P.textures[0]),i(7,w.textures[0]),i(8,(E??a).textures[0]),D(L,b.framebuffer,r,t,{...F,u_captureHistory:!1,u_hasAuxMask:!!E,u_auxMask:8}),P=b}k.length||(i(0,v.textures[0]),i(7,a.textures[0]),D(L,s.framebuffer,r,t,{...F,u_operation:0}))}else if(A){const l=$?A.sampleElapsed:0,k=l>0&&(!e.motion||V)?2**(-l/e.halfLife):0,P=$&&x.get(e.hold),y=k>0||l>0&&!!P;if($){const E=x.get(e.refresh),b=A.blocks,ce=b?.rect??[0,0,r,t],{cycle:Me,tiles:Pe}=ze(b?.grid,ce[2]-ce[0]);i(8,(E??a).textures[0]),i(10,(P??a).textures[0]),Object.assign(F,{u_auxMask:8,u_hasAuxMask:!!E,u_hasFlow:!!(e.field||V),u_needsRawMotion:!!e.motion,u_blockMemory:!!b,u_blockHold:10,u_hasBlockHold:!!P,u_blockRect:ce,u_blockCycle:Me,u_blockTiles:Pe,u_rawMotion:!!V,u_motionPerFrame:e.units==="pixels/frame",u_flowScale:e.direction==="backward"?e.fieldScale.map(Le=>-Le):e.fieldScale,u_flowVelocity:e.velocity,u_flowBlock:e.blockSize,u_smearElapsed:l,u_decay:k})}let w=A.value;if(A.capture){o.activeTexture(o.TEXTURE0),w=re.pop()??H();const E=S?.passes[u]??{width:r,height:t};w.resize(E.width,E.height),i(0,v.textures[0]),i(7,A.value?.textures[0]??a.textures[0]);const b=B&&h.feedbackMotion(e,T,A.decay>0?A.elapsed:0,r,t);D(L,w.framebuffer,E.width,E.height,{...F,u_passSize:[E.width,E.height],u_captureHistory:!0,u_hasHistory:$?y:!!A.value&&(!B||A.decay>0),u_hold:e.mode==="hold",u_decay:$?k:B||e.mode==="persistence"?A.decay:0,...b&&{u_feedbackTransform:b.transform,u_feedbackPivot:b.pivot,u_offset:b.offset,u_amplitude:b.wave,u_frequency:b.frequency,u_phase:b.theta,u_blockSize:b.blockSize,u_feedbackLinear:e.filter==="linear",u_gain:e.gain*(e.layer?d?.opacity??0:1),u_hasThreshold:!!e.threshold,u_threshold:e.threshold??[0,1]}}),A.save(w)}i(7,w.textures[0]),D(L,s.framebuffer,r,t,{...F,u_captureHistory:!1,u_hasHistory:!$||y})}else i(7,a.textures[0]),D(L,s.framebuffer,r,t,F);x.set(e.id,s)}for(const s of e.dependencies)if(n.lastUse.get(s)===u){const B=x.get(s);x.delete(s),B!==a&&![...x.values()].includes(B)&&he.push(B)}}n.captures.size&&c[Ne](De(n,x,r,t)),m&&c[qe]?.(m.finish(z(a.framebuffer,g[0],t-1-g[1]),z(x.get(n.output).framebuffer,g[0],t-1-g[1]))),i(0,x.get(n.output).textures[0]),D(L,C,r,t,{u_operation:0,u_effectProbe:0,u_cube:4,u_size:[r,t],u_passSize:[r,t]})}return Object.assign(Ce,{reset:de.clear})}export{Je as createRenderGraph,Ne as graphCapture,qe as graphEffectPixel,Xe as graphOwner};
