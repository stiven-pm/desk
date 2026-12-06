/** CSS de escena copiado del mock desk_black_white_orange_3d.html (líneas scene–cone). */
export const DESK_HERO_SCENE_CSS = `
:host { display: block; width: 100%; height: 100%; font-family: 'DM Sans', sans-serif; }
.scene{height:100%;position:relative;perspective:1000px;transform-style:preserve-3d;--mx:0deg;--my:0deg}
.scene-inner{position:absolute;inset:0;transform:rotateY(var(--mx)) rotateX(var(--my));transform-style:preserve-3d;transition:transform .18s ease-out}
.ring{position:absolute;width:440px;height:440px;border:2px solid #ff713c99;border-radius:50%;left:50%;top:50%;transform:translate(-50%,-50%) rotateX(70deg) rotateZ(-24deg);box-shadow:0 0 32px #ff5a1f33,inset 0 0 22px #ff5a1f20;animation:spin 18s linear infinite}
.ring.r2{width:520px;height:520px;border-color:#ffffff35;transform:translate(-50%,-50%) rotateX(70deg) rotateZ(40deg);animation:spin 26s linear infinite reverse}
@keyframes spin{to{rotate:0 0 1 360deg}}
.dash{position:absolute;width:min(440px,90%);left:50%;top:50%;transform:translate(-50%,-50%) translateZ(70px) rotateY(-12deg) rotateX(7deg) rotateZ(-4deg);border-radius:23px;padding:15px;background:linear-gradient(145deg,#ffffff,#dfe1e4);color:#17191d;box-shadow:0 40px 90px #000b,0 0 0 1px #ffffffa8;animation:dashfloat 6s ease-in-out infinite}
@keyframes dashfloat{0%,100%{translate:0 0}50%{translate:0 -13px}}
.dashhead{display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:800;padding:2px 5px 13px}
.dashlogo{background:#ff5a1f;color:#111;padding:5px 7px;border-radius:6px}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.metric{background:#f5f5f5;border:1px solid #e9e9e9;border-radius:12px;padding:11px 9px}
.metric small{display:block;font-size:9px;color:#777}
.metric strong{font:700 17px 'Space Grotesk',sans-serif;display:block;margin:4px 0}
.metric em{font-size:9px;color:#15965f;font-style:normal}
.chart{margin-top:9px;background:#fff;border:1px solid #eee;border-radius:12px;padding:13px}
.charttop{display:flex;justify-content:space-between;font-size:10px;font-weight:700}
.chart svg{width:100%;height:112px;overflow:visible}
.axis{stroke:#e8e8e8;stroke-width:1}
.curve{fill:none;stroke:#ff5a1f;stroke-width:3;stroke-linecap:round;stroke-dasharray:700;stroke-dashoffset:700;animation:draw 3s ease forwards}
.area{fill:url(#fade)}
@keyframes draw{to{stroke-dashoffset:0}}
.shape{position:absolute;transform-style:preserve-3d;filter:drop-shadow(0 22px 20px #0007)}
.cube{width:70px;height:70px;background:linear-gradient(135deg,#fff 0%,#aeb2b8 45%,#292c31 48%,#08090b 100%);border:1px solid #ffffffa8;border-radius:13px;transform:rotateX(52deg) rotateY(35deg) rotateZ(28deg);animation:levitate 7s ease-in-out infinite}
.cube.orange{background:linear-gradient(135deg,#ffb17f,#ff5a1f 55%,#a62c08);border-color:#ffbe9a}
.cube.one{top:6%;left:8%;width:56px;height:56px}
.cube.two{bottom:9%;left:6%;width:43px;height:43px;animation-delay:-2s}
.cube.three{top:13%;right:2%;width:35px;height:35px;animation-delay:-4s}
.cube.four{bottom:8%;right:9%;width:65px;height:65px;animation-delay:-3s}
@keyframes levitate{0%,100%{translate:0 0;rotate:0deg}50%{translate:0 -25px;rotate:10deg}}
.sphere{width:45px;height:45px;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff,#ff9b69 18%,#ff5a1f 48%,#802300 100%);box-shadow:inset -7px -8px 14px #57170088,0 18px 25px #0008;animation:bob 5s ease-in-out infinite}
.sphere.s1{right:7%;top:43%;width:58px;height:58px}
.sphere.s2{left:2%;top:42%;width:25px;height:25px;animation-delay:-2s}
@keyframes bob{50%{translate:0 -20px}}
.cone{position:absolute;width:0;height:0;border-left:35px solid transparent;border-right:35px solid transparent;border-bottom:90px solid #ff5a1f;filter:drop-shadow(0 20px 18px #0008);transform:rotate(30deg);animation:levitate 8s infinite}
.cone.c1{right:3%;bottom:12%}
@media(max-width:480px){.dash{width:95%}.ring{width:310px;height:310px}.ring.r2{width:360px;height:360px}}
`;

export const DESK_HERO_SCENE_INNER_HTML = `
<div class="ring"></div><div class="ring r2"></div>
<div class="shape cube one"></div><div class="shape cube orange two"></div><div class="shape cube three"></div><div class="shape cube orange four"></div><div class="shape sphere s1"></div><div class="shape sphere s2"></div><div class="cone c1"></div>
<div class="dash"><div class="dashhead"><span><b class="dashlogo">D</b> &nbsp; Resumen del negocio</span><span>Últimos 30 días</span></div><div class="metrics"><div class="metric"><small>Ventas totales</small><strong>$48.250</strong><em>↗ 12,5%</em></div><div class="metric"><small>Clientes</small><strong>1.240</strong><em>↗ 8,3%</em></div><div class="metric"><small>Crecimiento</small><strong>24,8%</strong><em>↗ 2,1%</em></div></div><div class="chart"><div class="charttop"><span>Rendimiento</span><span>Este mes</span></div><svg viewBox="0 0 380 120" preserveAspectRatio="none"><defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff5a1f" stop-opacity=".25"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></linearGradient></defs><path class="axis" d="M0 25H380M0 60H380M0 95H380"/><path class="area" d="M0 90 C35 85 40 45 75 62 S115 80 145 50 S185 68 218 37 S265 56 292 28 S340 43 380 12 L380 120 L0 120Z"/><path class="curve" d="M0 90 C35 85 40 45 75 62 S115 80 145 50 S185 68 218 37 S265 56 292 28 S340 43 380 12"/></svg></div></div>
`;