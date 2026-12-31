import { useEffect, useRef } from 'react';
import { Building2, BriefcaseBusiness } from 'lucide-react';

// A fluted torus with a slowly twisting cross-section. Render once and let
// the compositor move it so idle pages don't continuously run a GPU loop.
function render(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return;
  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part, source);
    gl.compileShader(part);
    gl.attachShader(program, part);
    gl.deleteShader(part);
  }
  shader(
    gl.VERTEX_SHADER,
    `
    attribute vec2 uv;
    varying vec3 normal;
    varying float groove;
    vec3 surface(vec2 st){
      float u=st.x,v=st.y;
      float r=.30+.10*cos(14.*u+3.*v)+.035*cos(28.*u+6.*v);
      float a=.535+r*cos(v);
      vec3 p=vec3(a*cos(u),a*sin(u),r*sin(v));
      p.yz=mat2(.88,.475,-.475,.88)*p.yz;
      p.xy=mat2(.84,-.542,.542,.84)*p.xy;
      return p;
    }
    void main(){
      vec3 p=surface(uv);
      normal=normalize(cross(surface(uv+vec2(.001,0.))-p,surface(uv+vec2(0.,.001))-p));
      groove=.5+.5*cos(14.*uv.x+3.*uv.y);
      gl_Position=vec4(p.xy,-p.z,1.);
    }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
    precision mediump float;
    varying vec3 normal;
    varying float groove;
    void main(){
      vec3 n=normalize(normal);
      float light=max(dot(n,normalize(vec3(.55,.82,.4))),0.);
      float gleam=pow(max(0.,dot(n,normalize(vec3(.35,.64,.8)))),32.);
      float rim=pow(1.-abs(n.z),3.);
      vec3 c=mix(vec3(.004,.055,.11),vec3(.0,.82,.74),light*.86+.11);
      c*=.32+.68*groove;
      c+=vec3(.43,1.,.95)*(gleam*.82+rim*.33);
      gl_FragColor=vec4(c,1.);
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const vertices = [];
  const steps = 320,
    rings = 100;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j <= rings; j++) {
      const v = ((i % 2 ? rings - j : j) * 2 * Math.PI) / rings;
      vertices.push((i * 2 * Math.PI) / steps, v, ((i + 1) * 2 * Math.PI) / steps, v);
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, 'uv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices.length / 2);
  gl.deleteBuffer(buffer);
  gl.deleteProgram(program);
  canvas.classList.add('ready');
}

export default function Orbit({ data }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const visible = matchMedia('(min-width: 851px)');
    const draw = () => {
      if (visible.matches && !canvas.classList.contains('ready')) render(canvas);
    };
    draw();
    visible.addEventListener('change', draw);
    return () => visible.removeEventListener('change', draw);
  }, []);
  return (
    <div className="orbit" aria-hidden="true">
      <canvas width="660" height="660" ref={ref} />
      {data && (
        <>
          <div className="float-card">
            <BriefcaseBusiness />
            <strong>{data.total.toLocaleString('en-IN')}</strong>Open roles
          </div>
          {data.companies > 0 && (
            <div className="float-card">
              <Building2 />
              <strong>{data.companies}</strong>External employers
            </div>
          )}
        </>
      )}
    </div>
  );
}
