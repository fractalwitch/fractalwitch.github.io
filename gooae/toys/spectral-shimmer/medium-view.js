/*VIEW-START*/
// Display mediums for Light Paint. The engine keeps painting light onto its film exactly as in the
// light medium; a view reads that film every frame and shows it another way:
//   film  : seen through a dichroic sheet (WebGL2): each colour splits into a transmitted part and a
//           reflected twin of the complementary band, both shifting with the sheet's angle
//   glyph : translated live into a glyph field (density-sorted letters, churn, streaming, bloom)
//   vault : down an infinity-mirror corridor: every frame folds the last one a generation deeper
//   foil     : on holographic foil: thin-film colour by light and tilt, facet glitter, parallax lift (holo-foil)
//   membrane : pressed up through a satin membrane: relief, slope colour, contour fringes, split ink (membrane-pass)
//   smoke    : breathed into a fog that rises, swirls and remembers, under the live light (push-fog)
// makeMediumView({ fx, gl, view, still }) -> { resize(w, h, ratio), render(dt, P, pointers), active() }
function makeMediumView(opt) {
  'use strict';
  var fx = opt.fx, glc = opt.gl, cv = opt.view, still = !!opt.still;
  var vx = cv.getContext('2d');
  var W = 1, H = 1, dpr = 1, t = 0, mode = 'light', tilt = [0, 0];
  function clamp(v, a, c) { return Math.max(a, Math.min(c, v)); }

  // ---------------- film: the dichroic sheet ----------------
  var gl = null, glOK = null, prog, U = {}, tex;
  var LAMS = [400, 440, 480, 520, 560, 600, 640, 680];
  function g3(l, mu, s1, s2) { var s = l < mu ? s1 : s2, q = (l - mu) / s; return Math.exp(-0.5 * q * q); }
  function cmf(l) { return [1.056 * g3(l, 599.8, 37.9, 31) + 0.362 * g3(l, 442, 16, 26.7) - 0.065 * g3(l, 501.1, 20.4, 26.2), 0.821 * g3(l, 568.8, 46.9, 40.5) + 0.286 * g3(l, 530.9, 16.3, 31.1), 1.217 * g3(l, 437, 11.8, 36) + 0.681 * g3(l, 459, 26, 13.8)]; }
  var MX = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
  var WR = [[], [], []];
  (function () { var sums = [0, 0, 0]; LAMS.forEach(function (l, i) { var x = cmf(l); for (var c = 0; c < 3; c++) { var v = MX[c][0] * x[0] + MX[c][1] * x[1] + MX[c][2] * x[2]; WR[c][i] = v; sums[c] += v; } }); for (var c = 0; c < 3; c++) for (var i = 0; i < 8; i++) WR[c][i] /= sums[c]; })();
  // three broad basis spectra, and the matrix that turns an rgb back into a mix of them exactly
  var BAS = [[610, 50], [545, 45], [455, 35]].map(function (b) { return LAMS.map(function (l) { return Math.exp(-Math.pow((l - b[0]) / b[1], 2)); }); });
  var M = [0, 1, 2].map(function (r) { return [0, 1, 2].map(function (c) { return BAS[c].reduce(function (a, v, i) { return a + v * WR[r][i]; }, 0); }); });
  function inv3(m) {
    var a = m[0][0], b = m[0][1], c = m[0][2], d = m[1][0], e = m[1][1], f = m[1][2], g = m[2][0], h = m[2][1], i = m[2][2];
    var A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]];
  }
  var MI = inv3(M);
  var FS = '#version 300 es\nprecision highp float;\n' +
    'uniform sampler2D uFx; uniform vec2 uRes; uniform float uT; uniform vec2 uTilt; uniform vec4 uFilm; uniform vec3 uLams;\n' +
    'uniform vec4 uCr[2]; uniform vec4 uCg[2]; uniform vec4 uCb[2]; uniform mat3 uInv; uniform vec4 uB[6];\n' +
    'out vec4 o;\n' +
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }\n' +
    'vec3 toRGB(vec4 a, vec4 b){ return vec3(dot(a,uCr[0]) + dot(b,uCr[1]), dot(a,uCg[0]) + dot(b,uCg[1]), dot(a,uCb[0]) + dot(b,uCb[1])); }\n' +
    'vec3 lin(vec3 c){ return c*c; }\n' +
    'void spec(vec3 rgb, out vec4 S0, out vec4 S1){ vec3 k = uInv*rgb; S0 = k.x*uB[0] + k.y*uB[2] + k.z*uB[4]; S1 = k.x*uB[1] + k.y*uB[3] + k.z*uB[5]; }\n' +
    'void band(float lc, out vec4 R0, out vec4 R1){\n' +
    '  vec4 l0 = vec4(400., 440., 480., 520.), l1 = vec4(560., 600., 640., 680.);\n' +
    '  vec4 q0 = (l0 - lc)/44., q1 = (l1 - lc)/44.; q0 *= q0; q1 *= q1;\n' +
    '  R0 = .92*exp(-q0*q0); R1 = .92*exp(-q1*q1);\n' +
    '}\n' +
    'void main(){\n' +
    '  vec2 uv = gl_FragCoord.xy/uRes, px = 1./uRes;\n' +
    '  vec3 c = lin(texture(uFx, uv).rgb), g1 = lin(textureLod(uFx, uv, 3.).rgb), g2 = lin(textureLod(uFx, uv, 5.).rgb);\n' +
    // the sheet's slope: the finger tilts it, it undulates, and the light swells it
    '  float lx = dot(textureLod(uFx, uv + vec2(px.x*5., 0.), 2.).rgb - textureLod(uFx, uv - vec2(px.x*5., 0.), 2.).rgb, vec3(.33));\n' +
    '  float ly = dot(textureLod(uFx, uv + vec2(0., px.y*5.), 2.).rgb - textureLod(uFx, uv - vec2(0., px.y*5.), 2.).rgb, vec3(.33));\n' +
    '  vec2 rip = vec2(sin(uv.y*9. + uT*.8) + .5*sin((uv.x + uv.y)*17. - uT*1.3), cos(uv.x*8. - uT*.6) + .5*cos((uv.x - uv.y)*13. + uT));\n' +
    '  vec2 slope = uTilt + uFilm.w*.3*rip + vec2(lx, ly)*2.5;\n' +
    '  vec3 n = normalize(vec3(-slope, 1.));\n' +
    '  vec3 v = normalize(vec3((uv - .5)*vec2(uRes.x/uRes.y, 1.)*.6, 1.));\n' +
    '  float ci = abs(dot(n, v));\n' +
    '  float lam0 = uFilm.x;\n' +
    '  if(uFilm.z > 1.){ float h = hash(floor(gl_FragCoord.xy/uFilm.z)); lam0 = h < .42 ? uLams.x : (h < .71 ? uLams.y : uLams.z); lam0 += (fract(h*9.1) - .5)*24.; }\n' +
    '  float lc = lam0*sqrt(max(1. - (1. - ci*ci)/(uFilm.y*uFilm.y), 0.));\n' +
    '  vec4 R0, R1; band(lc, R0, R1);\n' +
    '  vec4 S0, S1; spec(c + g1*.6 + g2*.5, S0, S1);\n' +
    '  vec3 trans = max(toRGB(S0*(1. - R0), S1*(1. - R1)), 0.);\n' +
    // the reflected twin: the band the sheet turns back lands beside the stroke, along the tilt
    '  vec2 off = slope*.04*vec2(uRes.y/uRes.x, 1.);\n' +
    '  vec3 r1 = lin(textureLod(uFx, uv + off, 1.5).rgb), r2 = lin(textureLod(uFx, uv + off*1.7, 4.).rgb);\n' +
    '  vec4 Q0, Q1; spec(r1 + r2*.8, Q0, Q1);\n' +
    '  vec3 refl = max(toRGB(Q0*R0, Q1*R1), 0.)*1.4;\n' +
    '  vec3 sheen = max(toRGB(R0, R1), 0.)*(.004 + .014*(1. - ci));\n' +
    // a hairline at tile seams, like the edges of cut film
    '  if(uFilm.z > 1.){ vec2 f = fract(gl_FragCoord.xy/uFilm.z); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y))*uFilm.z; sheen += vec3(.016, .014, .024)*smoothstep(1.5, 0., e); }\n' +
    '  vec3 col = trans + refl + sheen;\n' +
    '  col = col/(1. + col*.2);\n' +
    '  o = vec4(sqrt(col), 1.);\n' +
    '}\n';
  var FS2 = '#version 300 es\nprecision highp float;\n' +
    'uniform sampler2D uFx; uniform vec2 uRes; uniform float uT; uniform vec2 uTilt; uniform vec4 uK;\n' +
    'uniform vec4 uCr[2]; uniform vec4 uCg[2]; uniform vec4 uCb[2];\n' +
    'out vec4 o;\n' +
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }\n' +
    'vec3 toRGB(vec4 a, vec4 b){ return vec3(dot(a,uCr[0]) + dot(b,uCr[1]), dot(a,uCg[0]) + dot(b,uCg[1]), dot(a,uCb[0]) + dot(b,uCb[1])); }\n' +
    'vec3 lin(vec3 c){ return c*c; }\n' +
    'float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }\n' +
    // thin-film interference (n = 1.38): reflectance sin^2 of half the phase, per sample, normalised so white stays white
    'vec3 thin(float d, float c){ vec4 l0 = vec4(400., 440., 480., 520.), l1 = vec4(560., 600., 640., 680.); float opd = 2.*1.38*d*c;\n' +
    '  vec4 s0 = sin(3.14159*opd/l0), s1 = sin(3.14159*opd/l1); return max(toRGB(s0*s0, s1*s1), 0.)*2.; }\n' +
    'void main(){\n' +
    '  vec2 uv = gl_FragCoord.xy/uRes, px = 1./uRes;\n' +
    '  vec3 c = lin(texture(uFx, uv).rgb), g1 = lin(textureLod(uFx, uv, 3.).rgb), g2 = lin(textureLod(uFx, uv, 5.).rgb);\n' +
    '  vec3 v = normalize(vec3((uv - .5)*vec2(uRes.x/uRes.y, 1.)*.6, 1.));\n' +
    '  vec3 col;\n' +
    '  if(uK.x < .5){\n' +
    // holo foil: the light is lifted off the foil and shifts with tilt (parallax); the foil answers in thin-film colour
    '    vec2 par = uTilt*vec2(-1., 1.)*.012;\n' +
    '    vec3 lift = lin(texture(uFx, uv + par).rgb), lg = lin(textureLod(uFx, uv + par, 3.).rgb);\n' +
    '    float L = lum(c + g1*.7 + g2*.6);\n' +
    '    vec2 cell = floor(gl_FragCoord.xy/(9.*uK.w)); vec2 nf = vec2(hash(cell), hash(cell + 7.)) - .5;\n' +
    '    vec3 n = normalize(vec3(-(uTilt*vec2(1., -1.)*.45 + nf*.35), 1.));\n' +
    '    float ci = abs(dot(n, v));\n' +
    '    float d = 280. + 520.*clamp(L, 0., 1.4) + 110.*sin(uv.x*5. + uv.y*3.5 + uT*.15);\n' +
    '    vec3 ir = thin(d, ci);\n' +
    '    col = ir*(.006 + 1.2*L) + lift*.5 + lg*.3;\n' +
    '    float gl = step(.993, hash(cell + floor(uT*3.)))*pow(max(dot(normalize(nf + 1e-3), normalize(uTilt*vec2(1., -1.) + 1e-3)), 0.), 3.);\n' +
    '    col += vec3(1.)*gl*uK.y*(.06 + L*2.);\n' +
    '  } else {\n' +
    // membrane: the light presses up a satin skin: relief, slope colour, contour fringes, ink showing through split
    '    float hl = lum(textureLod(uFx, uv, 2.5).rgb)*.7 + lum(g2)*1.2;\n' +
    '    float hx = (lum(textureLod(uFx, uv + vec2(px.x*6., 0.), 2.5).rgb) - lum(textureLod(uFx, uv - vec2(px.x*6., 0.), 2.5).rgb));\n' +
    '    float hy = (lum(textureLod(uFx, uv + vec2(0., px.y*6.), 2.5).rgb) - lum(textureLod(uFx, uv - vec2(0., px.y*6.), 2.5).rgb));\n' +
    '    float k = 5.*uK.z; vec3 n = normalize(vec3(-hx*k, -hy*k, 1.));\n' +
    '    vec3 Ld = normalize(vec3(-.45 + uTilt.x*.6, .5 - uTilt.y*.6, .75));\n' +
    '    float dif = max(dot(n, Ld), 0.), sp = pow(max(dot(reflect(-Ld, n), vec3(0., 0., 1.)), 0.), 36.);\n' +
    '    float slope = clamp(length(vec2(hx, hy))*k*1.6, 0., 1.);\n' +
    '    vec3 temp = mix(vec3(.15, .45, 1.), vec3(1., .35, .18), smoothstep(.15, .85, slope));\n' +
    '    vec3 skin = vec3(.012, .006, .018)*(.3 + 1.4*dif) + temp*slope*.35*(.4 + dif);\n' +
    '    vec3 fr = thin(500. + hl*900.*uK.z, n.z)*smoothstep(.01, .08, hl)*(.08 + .1*sin(hl*60. - uT*.6));\n' +
    '    vec2 sh = n.xy*.006;\n' +
    '    vec3 inkc = vec3(lin(texture(uFx, uv + sh).rgb).r, c.g, lin(texture(uFx, uv - sh).rgb).b);\n' +
    '    col = skin + fr + vec3(1., .95, .9)*sp*(.25 + hl) + inkc*.55 + g1*.25;\n' +
    '  }\n' +
    '  col = col/(1. + col*.2);\n' +
    '  o = vec4(sqrt(col), 1.);\n' +
    '}\n';
  var prog2, U2 = {};
  function initGL() {
    glOK = false;
    try {
      gl = glc.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false });
      if (!gl) return;
      var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      var n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(prog, i); U[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(prog, info.name); }
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.useProgram(prog);
      gl.uniform4fv(U.uCr, new Float32Array(WR[0])); gl.uniform4fv(U.uCg, new Float32Array(WR[1])); gl.uniform4fv(U.uCb, new Float32Array(WR[2]));
      gl.uniform4fv(U.uB, new Float32Array([].concat(BAS[0], BAS[1], BAS[2])));
      gl.uniformMatrix3fv(U.uInv, false, new Float32Array([MI[0][0], MI[1][0], MI[2][0], MI[0][1], MI[1][1], MI[2][1], MI[0][2], MI[1][2], MI[2][2]]));
      prog2 = gl.createProgram();
      gl.attachShader(prog2, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(prog2, sh(gl.FRAGMENT_SHADER, FS2));
      gl.bindAttribLocation(prog2, 0, 'p'); gl.linkProgram(prog2);
      if (!gl.getProgramParameter(prog2, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog2));
      var n2 = gl.getProgramParameter(prog2, gl.ACTIVE_UNIFORMS);
      for (var i2 = 0; i2 < n2; i2++) { var inf2 = gl.getActiveUniform(prog2, i2); U2[inf2.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(prog2, inf2.name); }
      gl.useProgram(prog2);
      gl.uniform4fv(U2.uCr, new Float32Array(WR[0])); gl.uniform4fv(U2.uCg, new Float32Array(WR[1])); gl.uniform4fv(U2.uCb, new Float32Array(WR[2]));
      glOK = true;
    } catch (e) { glOK = false; if (window.console) console.warn('dichroic film view unavailable:', e.message); }
  }
  function renderFilm(P) {
    if (glOK === null) initGL();
    if (!glOK) { vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalCompositeOperation = 'copy'; vx.drawImage(fx, 0, 0, cv.width, cv.height); vx.globalCompositeOperation = 'source-over'; return false; }
    gl.viewport(0, 0, glc.width, glc.height); gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fx);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(U.uFx, 0); gl.uniform2f(U.uRes, glc.width, glc.height); gl.uniform1f(U.uT, t);
    var k = P.filmTilt * 1.1; gl.uniform2f(U.uTilt, tilt[0] * k, -tilt[1] * k);
    gl.uniform4f(U.uFilm, P.filmNm, P.filmN, P.filmTiles > 0.01 ? (18 + (1 - P.filmTiles) * 90) * Math.min(dpr, 1.5) : 0, still ? 0 : P.filmRipple);
    gl.uniform3f(U.uLams, 470, 545, 630);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  function renderSkin(P, which) {
    if (glOK === null) initGL();
    if (!glOK) { vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalCompositeOperation = 'copy'; vx.drawImage(fx, 0, 0, cv.width, cv.height); vx.globalCompositeOperation = 'source-over'; return false; }
    gl.viewport(0, 0, glc.width, glc.height); gl.useProgram(prog2);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fx);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(U2.uFx, 0); gl.uniform2f(U2.uRes, glc.width, glc.height); gl.uniform1f(U2.uT, t);
    gl.uniform2f(U2.uTilt, tilt[0], tilt[1]);
    gl.uniform4f(U2.uK, which, P.foilGlitter, P.membraneHeight, Math.min(dpr, 1.5));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  // ---------------- fog memory: the light breathed into a drifting fog ----------------
  var frameN = 0, fog = document.createElement('canvas'), fgx = fog.getContext('2d'), fog2 = document.createElement('canvas'), fg2 = fog2.getContext('2d');
  function renderSmoke(P) {
    var cw = Math.max(1, cv.width >> 1), ch = Math.max(1, cv.height >> 1);
    if (fog.width !== cw || fog.height !== ch) { fog.width = fog2.width = cw; fog.height = fog2.height = ch; }
    // advect: horizontal strips slide on a slow sine field, the whole fog rises and breathes outward a touch
    fg2.globalCompositeOperation = 'copy'; fg2.drawImage(fog, 0, 0);
    fgx.globalCompositeOperation = 'source-over'; fgx.fillStyle = '#000'; fgx.fillRect(0, 0, cw, ch);
    var band = 6, rise = (still ? 0.2 : 1) * P.smokeRise * 0.7, sw = (still ? 0.2 : 1) * P.smokeSwirl, odd = (frameN++) & 1;
    fgx.globalAlpha = P.smokeMemory;
    // alternate the two shears each frame: rows slide sideways, then columns slide up and down; together they curl
    if (!odd) for (var y = 0; y < ch; y += band) {
      var dx = (Math.sin(y * 0.045 + t * 0.9) + 0.7 * Math.sin(y * 0.017 - t * 0.5 + 2)) * 0.45 * sw;
      fgx.drawImage(fog2, 0, y, cw, band, dx, y - rise, cw, band + 0.6);
    } else for (var x = 0; x < cw; x += band) {
      var dy = (Math.sin(x * 0.045 - t * 0.8 + 1) + 0.7 * Math.sin(x * 0.019 + t * 0.6)) * 0.45 * sw;
      fgx.drawImage(fog2, x, 0, band, ch, x, dy - rise, band + 0.6, ch);
    }
    fgx.globalAlpha = 1;
    // breathe in this frame's light
    fgx.globalCompositeOperation = 'lighter'; fgx.globalAlpha = 0.16; fgx.drawImage(fx, 0, 0, cw, ch); fgx.globalAlpha = 1;
    fgx.globalCompositeOperation = 'source-over';
    vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalCompositeOperation = 'copy'; vx.imageSmoothingEnabled = true; vx.drawImage(fog, 0, 0, cv.width, cv.height);
    vx.globalCompositeOperation = 'source-over';
  }

  // ---------------- glyph: the exposure as a living glyph field ----------------
  var SETS = {
    alpha: ' .:-=+*#%@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&$',
    binary: ' 01',
    blocks: ' ·░▒▓█▀▄▌▐■□▪▫',
    sigil: ' ·∴∵⋆✧✦⟡◇◆◈☽☾✶✷✸⊹≋⟁⧖⌘',
    math: ' .-+=<>∑∫∂∇∞≈≠±×÷√πλΩμ∆0123456789'
  };
  var atlas = document.createElement('canvas'), ax = atlas.getContext('2d'), order = [], cellW = 6, cellH = 10, atlasKey = '';
  var sm = document.createElement('canvas'), smx = sm.getContext('2d', { willReadFrequently: true }), mid = document.createElement('canvas'), midx = mid.getContext('2d');
  var colc = document.createElement('canvas'), colx = colc.getContext('2d'), b4 = document.createElement('canvas'), b4x = b4.getContext('2d'), b12 = document.createElement('canvas'), b12x = b12.getContext('2d');
  function buildAtlas(P) {
    var r = Math.min(dpr, 2), px = P.glyphPx * r, set = SETS[P.glyphSet] || SETS.alpha, key = set + '|' + px;
    if (key === atlasKey) return; atlasKey = key;
    cellW = Math.max(3, Math.round(px * 0.62)); cellH = Math.max(5, Math.round(px * 1.08));
    var chars = Array.from(set).filter(function (ch) { return ch !== ' '; });
    atlas.width = chars.length * cellW; atlas.height = cellH;
    ax.clearRect(0, 0, atlas.width, atlas.height); ax.fillStyle = '#fff'; ax.textAlign = 'center'; ax.textBaseline = 'middle';
    ax.font = px + 'px ui-monospace, Menlo, Consolas, monospace';
    chars.forEach(function (ch, i) { ax.fillText(ch, i * cellW + cellW / 2, cellH * 0.54); });
    var d = ax.getImageData(0, 0, atlas.width, atlas.height).data, ink = chars.map(function () { return 0; });
    for (var y = 0; y < cellH; y++) for (var x = 0; x < atlas.width; x++) ink[Math.floor(x / cellW)] += d[(y * atlas.width + x) * 4 + 3];
    order = chars.map(function (_, i) { return i; }).filter(function (i) { return ink[i] > 0; }).sort(function (a, b) { return ink[a] - ink[b]; });
  }
  function hash3(a, b, c) { var h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); }
  function renderGlyph(P) {
    buildAtlas(P);
    var cw = cv.width, ch = cv.height, cols = Math.ceil(cw / cellW), rows = Math.ceil(ch / cellH);
    if (sm.width !== cols || sm.height !== rows) { sm.width = cols; sm.height = rows; colc.width = cols; colc.height = rows; mid.width = cols * 3; mid.height = rows * 3; }
    // paint soft, sample small: two steps down so thin strokes survive as grey levels
    midx.globalCompositeOperation = 'copy'; midx.imageSmoothingEnabled = true; midx.drawImage(fx, 0, 0, mid.width, mid.height);
    smx.globalCompositeOperation = 'copy'; smx.imageSmoothingEnabled = true; smx.drawImage(mid, 0, 0, cols, rows);
    var src = smx.getImageData(0, 0, cols, rows), d = src.data, out = colx.createImageData(cols, rows), od = out.data;
    var n = order.length, flowT = Math.floor(t * P.glyphFlow), flick = Math.floor(t * P.glyphFlicker);
    vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalCompositeOperation = 'source-over'; vx.clearRect(0, 0, cw, ch);
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var i = (r * cols + c) * 4, R = d[i], G = d[i + 1], B = d[i + 2];
      var L = (0.3 * R + 0.59 * G + 0.11 * B) / 255;
      var Lr = c + 1 < cols ? (0.3 * d[i + 4] + 0.59 * d[i + 5] + 0.11 * d[i + 6]) / 255 : L, Ld = r + 1 < rows ? (0.3 * d[i + cols * 4] + 0.59 * d[i + cols * 4 + 1] + 0.11 * d[i + cols * 4 + 2]) / 255 : L;
      L = L * 1.7 + (Math.abs(L - Lr) + Math.abs(L - Ld)) * 0.9;
      var snow = L < 0.05 && hash3(c, r - flowT, flick + 7) < 0.004;
      if (L < 0.05 && !snow) continue;
      var v = snow ? 0.02 : Math.pow(clamp((L - 0.5) * 1.25 + 0.5, 0, 1), 0.9);
      var j = clamp(Math.round(v * (n - 1) + (hash3(c, r - flowT, flick) - 0.5) * 1.5), 0, n - 1);
      vx.drawImage(atlas, order[j] * cellW, 0, cellW, cellH, c * cellW, r * cellH, cellW, cellH);
      var mx = Math.max(R, G, B, 1), k = snow ? 0.35 : Math.min(1, 0.35 + L * 1.3);
      od[i] = R / mx * 255 * k; od[i + 1] = G / mx * 255 * k; od[i + 2] = B / mx * 255 * k; od[i + 3] = 255;
      if (snow) { od[i] = 120; od[i + 1] = 110; od[i + 2] = 160; }
    }
    colx.putImageData(out, 0, 0);
    // colour rides separately: one stretched draw tints every letter
    vx.globalCompositeOperation = 'source-in'; vx.imageSmoothingEnabled = false; vx.drawImage(colc, 0, 0, cw, ch); vx.imageSmoothingEnabled = true;
    // bloom: down to 1/4 and 1/12, added back
    var w4 = Math.max(1, cw >> 2), h4 = Math.max(1, ch >> 2), w12 = Math.max(1, Math.round(cw / 12)), h12 = Math.max(1, Math.round(ch / 12));
    if (b4.width !== w4 || b4.height !== h4) { b4.width = w4; b4.height = h4; b12.width = w12; b12.height = h12; }
    b4x.globalCompositeOperation = 'copy'; b4x.drawImage(cv, 0, 0, w4, h4); b12x.globalCompositeOperation = 'copy'; b12x.drawImage(b4, 0, 0, w12, h12);
    vx.globalCompositeOperation = 'lighter'; vx.globalAlpha = 0.55; vx.drawImage(b4, 0, 0, cw, ch); vx.globalAlpha = 0.45; vx.drawImage(b12, 0, 0, cw, ch);
    vx.globalAlpha = 1; vx.globalCompositeOperation = 'source-over';
  }

  // ---------------- vault: an infinity-mirror corridor ----------------
  var prev = document.createElement('canvas'), pvx = prev.getContext('2d');
  var PAL = { blue: ['#3d8bff', '#79c6ff'], violet: ['#8a5bff', '#e2a6ff'], emerald: ['#1fd69c', '#9dffd6'], gold: ['#ffb43d', '#ffe39a'], melt: ['#ff3fb4', '#a6ff3a'] };
  function renderVault(P) {
    var cw = cv.width, ch = cv.height, s = Math.min(cw, ch);
    if (prev.width !== cw || prev.height !== ch) { prev.width = cw; prev.height = ch; }
    var vpx = cw / 2 + tilt[0] * cw * 0.06, vpy = ch / 2 + tilt[1] * ch * 0.06;
    vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalAlpha = 1; vx.globalCompositeOperation = 'source-over';
    vx.fillStyle = '#000'; vx.fillRect(0, 0, cw, ch);
    // the corridor: last frame, one reflection deeper, twisted a little
    vx.save(); vx.translate(vpx, vpy); vx.rotate(still ? 0 : P.vaultSpiral * 0.06); vx.scale(P.vaultZoom, P.vaultZoom); vx.translate(-cw / 2, -ch / 2);
    vx.globalAlpha = P.vaultDepth; vx.drawImage(prev, 0, 0); vx.restore(); vx.globalAlpha = 1;
    // the chamber's wall lines, with pulses running along them; the feedback nests them into frames
    var pal = P.vaultPalette === 'spectral' ? ['hsl(' + ((t * 40) % 360) + ',100%,62%)', 'hsl(' + ((t * 40 + 150) % 360) + ',100%,70%)'] : (PAL[P.vaultPalette] || PAL.blue);
    var hw = cw * 0.47, hh = ch * 0.47, x0 = cw / 2 - hw, y0 = ch / 2 - hh, lw = Math.max(1, s * 0.0025);
    vx.globalCompositeOperation = 'lighter';
    vx.strokeStyle = pal[0]; vx.globalAlpha = 0.28 * P.vaultLines; vx.lineWidth = lw * 1.4; vx.strokeRect(x0, y0, hw * 2, hh * 2);
    vx.globalAlpha = 0.12 * P.vaultLines; vx.lineWidth = lw * 5; vx.strokeRect(x0, y0, hw * 2, hh * 2);
    if (P.vaultLines > 0.05) {
      var per = 2 * (hw + hh) * 2, sp = (t * s * 0.35) % per;
      for (var k = 0; k < 4; k++) {
        var q = (sp + k * per / 4) % per, x, y, e = q % (2 * (hw + hh) * 2);
        if (e < 2 * hw) { x = x0 + e; y = y0; } else if (e < 2 * hw + 2 * hh) { x = x0 + 2 * hw; y = y0 + e - 2 * hw; } else if (e < 4 * hw + 2 * hh) { x = x0 + 2 * hw - (e - 2 * hw - 2 * hh); y = y0 + 2 * hh; } else { x = x0; y = y0 + 2 * hh - (e - 4 * hw - 2 * hh); }
        var gr = vx.createRadialGradient(x, y, 0, x, y, s * 0.03); gr.addColorStop(0, pal[1]); gr.addColorStop(1, 'rgba(0,0,0,0)');
        vx.globalAlpha = 0.9 * P.vaultLines; vx.fillStyle = gr; vx.fillRect(x - s * 0.03, y - s * 0.03, s * 0.06, s * 0.06);
      }
    }
    // the painted light is the front window
    vx.globalAlpha = 1; vx.drawImage(fx, 0, 0, cw, ch);
    pvx.globalCompositeOperation = 'copy'; pvx.drawImage(cv, 0, 0);
    // the thick glass shell sits on top and is never folded into the corridor
    vx.globalCompositeOperation = 'source-over'; var m = s * 0.018;
    vx.lineJoin = 'round';
    vx.globalAlpha = 0.5; vx.strokeStyle = 'rgba(30,60,140,1)'; vx.lineWidth = m * 2.2; vx.strokeRect(0, 0, cw, ch);
    vx.globalAlpha = 0.45; vx.strokeStyle = pal[1]; vx.lineWidth = Math.max(1, m * 0.12); vx.strokeRect(m * 1.1, m * 1.1, cw - m * 2.2, ch - m * 2.2);
    vx.globalAlpha = 0.25; vx.strokeStyle = '#fff'; vx.beginPath(); vx.moveTo(m * 1.6, ch * 0.3); vx.lineTo(m * 1.6, m * 1.6); vx.lineTo(cw * 0.3, m * 1.6); vx.stroke();
    vx.globalAlpha = 1;
  }

  function resize(w, h, ratio) {
    W = w; H = h; dpr = ratio || 1; var r = Math.min(dpr, 1.5);
    var cw = Math.max(1, Math.round(w * r)), ch = Math.max(1, Math.round(h * r));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    if (glc.width !== cw || glc.height !== ch) { glc.width = cw; glc.height = ch; }
    atlasKey = '';
  }
  function render(dt, P, pointers) {
    t += still ? 0 : dt;
    mode = P.medium;
    if (['film', 'glyph', 'vault', 'foil', 'membrane', 'smoke'].indexOf(mode) < 0) return;
    // the sheet and the corridor lean toward the finger; with no finger they drift
    var tx = Math.sin(t * 0.13) * 0.45, ty = Math.cos(t * 0.11) * 0.35, ids = Object.keys(pointers || {});
    if (ids.length) { var p = pointers[ids[ids.length - 1]]; tx = clamp(p.x / Math.max(W, 1) * 2 - 1, -1, 1); ty = clamp(p.y / Math.max(H, 1) * 2 - 1, -1, 1); }
    var k = Math.min(1, dt * 4); tilt[0] += (tx - tilt[0]) * k; tilt[1] += (ty - tilt[1]) * k;
    if (mode === 'film' || mode === 'foil' || mode === 'membrane') { var ok = mode === 'film' ? renderFilm(P) : renderSkin(P, mode === 'foil' ? 0 : 1); glc.style.visibility = ok ? 'visible' : 'hidden'; cv.style.visibility = ok ? 'hidden' : 'visible'; }
    else if (mode === 'smoke') { glc.style.visibility = 'hidden'; cv.style.visibility = 'visible'; renderSmoke(P); }
    else { glc.style.visibility = 'hidden'; cv.style.visibility = 'visible'; if (mode === 'glyph') renderGlyph(P); else renderVault(P); }
  }
  return { resize: resize, render: render, active: function () { return ['film', 'glyph', 'vault', 'foil', 'membrane', 'smoke'].indexOf(mode) >= 0; } };
}
/*VIEW-END*/
