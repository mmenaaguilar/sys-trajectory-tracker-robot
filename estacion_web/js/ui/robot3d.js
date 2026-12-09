// Escena 3D: replica del brazo (sus STL reales), mesa, trayectorias, estela del LED y cursor.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import * as kin from '../nucleo/kin.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
const R = Math.PI / 180;

// ===== PARAMETROS DE ESTE ARCHIVO =====
// colores de la escena: trazo bien / con problemas, traslados, puntos, seleccion y estela del LED
const COL = { ok: 0x2fd27a, mal: 0xff5a5a, salto: 0x8a8f98, punto: 0xe8edf3, sel: 0xffc84a, estela: 0x6fe3ff };

export class Escena {
  constructor(div) {
    this.div = div;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    div.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x14171c);
    this.camera = new THREE.PerspectiveCamera(40, 1, 1, 5000);
    this.camera.position.set(430, -330, 330);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(90, 0, 110);
    this.controls.enableDamping = true;
    this.controls.update();

    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x30343a, 1.6));
    const sol = new THREE.DirectionalLight(0xffffff, 2.2);
    sol.position.set(250, -300, 500);
    this.scene.add(sol);
    const contra = new THREE.DirectionalLight(0x9fb6ff, 0.8);
    contra.position.set(-300, 250, 200);
    this.scene.add(contra);

    // mesa: cuadricula de 10 mm, ejes X (frente) e Y (izquierda)
    const mesa = new THREE.Mesh(new THREE.PlaneGeometry(520, 440),
      new THREE.MeshStandardMaterial({ color: 0x1d2229, roughness: 0.95 }));
    mesa.position.set(110, 0, -0.5);
    this.scene.add(mesa);
    const grid = new THREE.GridHelper(440, 44, 0x39414c, 0x272d35);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(110, 0, 0);
    this.scene.add(grid);
    const flecha = (dir, color) => this.scene.add(new THREE.ArrowHelper(new THREE.Vector3(...dir), new THREE.Vector3(0, 0, 0.5), 60, color, 8, 5));
    flecha([1, 0, 0], 0xd9534f);
    flecha([0, 1, 0], 0x5cb85c);

    this.capaTray = new THREE.Group();
    this.scene.add(this.capaTray);
    this.capaExtra = new THREE.Group();     // pieza, plano de dibujo, zona alcanzable
    this.scene.add(this.capaExtra);

    // estela del LED (light painting virtual)
    this.maxEstela = 60000;
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxEstela * 3), 3));
    ge.setDrawRange(0, 0);
    this.estela = new THREE.Line(ge, new THREE.LineBasicMaterial({ color: COL.estela, transparent: true, opacity: 0.95 }));
    this.estela.frustumCulled = false;
    this.nEstela = 0;
    this.estelaCortada = true;
    this.scene.add(this.estela);

    // cursor para agregar puntos
    this.cursor = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xffc84a, emissive: 0x553300 }));
    this.cursor.position.set(130, 0, 130);
    this.scene.add(this.cursor);
    this.tc = new TransformControls(this.camera, this.renderer.domElement);
    this.tc.setSize(0.8);
    this.tc.addEventListener('dragging-changed', e => { this.controls.enabled = !e.value; if (!e.value && this.onFinArrastre) this.onFinArrastre(); });
    this.tc.addEventListener('objectChange', () => this._movido());
    this.tc.attach(this.cursor);
    this.scene.add(this.tc.getHelper());
    this.objetoArrastrado = 'cursor';

    // clic en un punto de la trayectoria para seleccionarlo
    this.ray = new THREE.Raycaster();
    this.ray.params.Points.threshold = 4;
    let abajo = null;
    this.renderer.domElement.addEventListener('pointerdown', e => { abajo = [e.clientX, e.clientY]; });
    this.renderer.domElement.addEventListener('pointerup', e => {
      if (!abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 4 || this.tc.dragging) return;
      this._clic(e);
    });

    new ResizeObserver(() => this._tamano()).observe(div);
    this._tamano();
    this.qMostrado = [0, 0, 0, 0];
    this.qObjetivo = null;
    const animar = () => {
      requestAnimationFrame(animar);
      if (this.qObjetivo) {   // telemetria a 10 Hz: se suaviza para que se vea fluido
        const q = this.qMostrado.map((v, j) => v + (this.qObjetivo[j] - v) * 0.35);
        this.setQ(q);
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    animar();
  }

  _tamano() {
    const w = this.div.clientWidth, h = this.div.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async cargarRobot(base) {
    const ens = await (await fetch(base + 'ensamble.json')).json();
    const loader = new STLLoader();
    const geoms = {};
    for (const p of ens.partes) {
      if (!geoms[p.archivo]) geoms[p.archivo] = loader.loadAsync(base + p.archivo);
    }
    const matPieza = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.55, metalness: 0.0 });
    const matServo = new THREE.MeshStandardMaterial({ color: 0x2f6fd6, roughness: 0.4 });
    const crear = (fantasma) => {
      const raiz = new THREE.Group();
      const juntas = [];
      let padre = raiz, pAnt = new THREE.Vector3();
      const grupos = [];   // contenido (en coordenadas del mundo en home) de cada eslabon
      const fijo = new THREE.Group();
      raiz.add(fijo);
      for (let k = 0; k < 4; k++) {
        const e = ens.ejes[k], P = new THREE.Vector3(...e.punto);
        const j = new THREE.Group();
        j.position.copy(P.clone().sub(pAnt));
        padre.add(j);
        const off = new THREE.Group();
        off.position.copy(P.clone().negate());
        j.add(off);
        juntas.push(j);
        grupos.push(off);
        // la junta siguiente cuelga de esta, relativa a su pivote
        padre = j;
        pAnt = P;
      }
      return { raiz, juntas, grupos, fijo, fantasma };
    };
    this.robot = crear(false);
    this.fantasma = crear(true);
    const matF = new THREE.MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: 0.13, depthWrite: false });
    for (const p of ens.partes) {
      const g = (await geoms[p.archivo]).clone();
      const m = new THREE.Matrix4().set(...p.matriz.flat());
      g.applyMatrix4(m);
      g.computeVertexNormals();
      for (const rb of [this.robot, this.fantasma]) {
        const mesh = new THREE.Mesh(g, rb.fantasma ? matF : p.tipo === 'servo' ? matServo : matPieza);
        (p.eslabon < 0 ? rb.fijo : rb.grupos[p.eslabon]).add(mesh);
      }
    }
    // LED en la punta (y una varilla si la punta es mas larga que el gancho)
    this.ejes = ens.ejes;
    for (const rb of [this.robot, this.fantasma]) {
      const led = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0x6fe3ff, emissive: 0x0b2a33, emissiveIntensity: 1 }));
      const varilla = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1, 10), new THREE.MeshStandardMaterial({ color: 0x9aa3ad }));
      varilla.rotation.x = Math.PI / 2;
      rb.grupos[3].add(led, varilla);
      rb.led = led;
      rb.varilla = varilla;
      if (rb.fantasma) { led.material = matF; varilla.material = matF; }
    }
    this.scene.add(this.robot.raiz);
    this.scene.add(this.fantasma.raiz);
    this.fantasma.raiz.visible = false;
    this.actualizarPunta();
    this.setQ([0, 0, 0, 0]);
  }

  // coloca el LED segun L3 (en el mundo, con el brazo en home, la punta esta sobre el eje de la muneca)
  actualizarPunta() {
    const e3 = this.ejes[3].punto;
    for (const rb of [this.robot, this.fantasma]) {
      rb.led.position.set(kin.K.A0, kin.K.DLAT, e3[2] + kin.K.L3);
      const extra = kin.K.L3 - 89.1;
      rb.varilla.visible = extra > 1;
      if (extra > 1) {
        rb.varilla.scale.set(1, extra, 1);
        rb.varilla.position.set(kin.K.A0, kin.K.DLAT, e3[2] + 89.1 + extra / 2);
      }
    }
  }

  _aplicarQ(rb, q) {
    rb.juntas[0].rotation.z = q[0] * R;
    for (let k = 1; k < 4; k++) rb.juntas[k].rotation.y = q[k] * R;
  }

  setQ(q) {
    if (!this.robot) return;
    this.qMostrado = q.slice();
    this._aplicarQ(this.robot, q);
  }
  seguirTelemetria(q) { this.qObjetivo = q.slice(); }
  dejarTelemetria() { this.qObjetivo = null; }

  setLed(on) {
    if (!this.robot) return;
    this.robot.led.material.emissive.setHex(on ? 0x6fe3ff : 0x0b2a33);
    this.robot.led.material.emissiveIntensity = on ? 2.5 : 1;
  }

  mostrarFantasma(q) {
    if (!this.fantasma) return;
    this.fantasma.raiz.visible = !!q;
    if (q) this._aplicarQ(this.fantasma, q);
  }

  // ---- estela ----
  borrarEstela() { this.nEstela = 0; this.estela.geometry.setDrawRange(0, 0); this.estelaCortada = true; }
  agregarEstela(p, on) {
    // un salto sin LED corta la linea: se marca con un punto repetido "invisible" (NaN no sirve en WebGL)
    if (!on) { this.estelaCortada = true; return; }
    if (this.nEstela >= this.maxEstela - 2) return;
    const a = this.estela.geometry.attributes.position;
    if (this.estelaCortada && this.nEstela > 0) {
      // segmento de corte: dos puntos iguales en la posicion nueva hacen el salto casi invisible
      // (se dibuja como LineSegments en pares seria mas limpio, pero asi alcanza con una sola linea)
      this._nuevaEstela();
    }
    this.estelaCortada = false;
    const g = this.estela.geometry, b = g.attributes.position;
    b.setXYZ(this.nEstela, p[0], p[1], p[2]);
    this.nEstela++;
    g.setDrawRange(0, this.nEstela);
    b.needsUpdate = true;
  }
  _nuevaEstela() {
    // congela la estela actual como linea aparte y empieza otra
    const g = this.estela.geometry;
    const pos = g.attributes.position.array.slice(0, this.nEstela * 3);
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const l = new THREE.Line(ng, this.estela.material);
    l.userData.estela = true;
    this.scene.add(l);
    (this.estelasViejas = this.estelasViejas || []).push(l);
    this.nEstela = 0;
    g.setDrawRange(0, 0);
  }
  limpiarEstelas() {
    for (const l of this.estelasViejas || []) { this.scene.remove(l); l.geometry.dispose(); }
    this.estelasViejas = [];
    this.borrarEstela();
  }

  // ---- trayectorias del programa ----
  // trazos: [{puntos}], estado: [{malDesde}] , sel: {trazo, punto}
  dibujarPrograma(trazos, estado = [], sel = null) {
    for (const o of [...this.capaTray.children]) { this.capaTray.remove(o); o.geometry?.dispose(); }
    let ant = kin.fk([0, 0, 0, 0]);
    this.objPuntos = [];
    trazos.forEach((tz, i) => {
      if (!tz.puntos.length) return;
      const pts = tz.puntos.map(p => new THREE.Vector3(...p));
      // tramo sin dibujar (movimiento articular): linea punteada gris
      const gj = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...ant), pts[0]]);
      const lj = new THREE.Line(gj, new THREE.LineDashedMaterial({ color: COL.salto, dashSize: 4, gapSize: 4 }));
      lj.computeLineDistances();
      this.capaTray.add(lj);
      const mal = estado[i]?.malDesde ?? Infinity;
      const tramo = (a, b, color) => {
        if (b - a < 1) return;
        const g = new THREE.BufferGeometry().setFromPoints(pts.slice(a, b + 1 > pts.length ? pts.length : b + 1));
        this.capaTray.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color, linewidth: 2 })));
      };
      const corte = Math.min(mal, pts.length - 1);
      tramo(0, corte, COL.ok);
      if (mal < pts.length) tramo(Math.max(0, mal - 1), pts.length - 1, COL.mal);
      // puntos (para seleccionar con clic)
      const colores = new Float32Array(pts.length * 3);
      const c = new THREE.Color();
      pts.forEach((_, k) => {
        c.setHex(sel && sel.trazo === i && sel.punto === k ? COL.sel : k >= mal ? COL.mal : (sel && sel.trazo === i ? COL.punto : 0x7d8794));
        colores.set([c.r, c.g, c.b], k * 3);
      });
      const gp = new THREE.BufferGeometry().setFromPoints(pts);
      gp.setAttribute('color', new THREE.BufferAttribute(colores, 3));
      const ptsObj = new THREE.Points(gp, new THREE.PointsMaterial({ size: tz.puntos.length > 60 ? 3 : 5, vertexColors: true, sizeAttenuation: false }));
      ptsObj.userData.trazo = i;
      this.capaTray.add(ptsObj);
      this.objPuntos.push(ptsObj);
      ant = tz.puntos[tz.puntos.length - 1];
    });
    if (trazos.length) {
      const gj = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...ant), new THREE.Vector3(...kin.fk([0, 0, 0, 0]))]);
      const lj = new THREE.Line(gj, new THREE.LineDashedMaterial({ color: COL.salto, dashSize: 4, gapSize: 4, transparent: true, opacity: 0.5 }));
      lj.computeLineDistances();
      this.capaTray.add(lj);
    }
  }

  _clic(e) {
    if (!this.objPuntos) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(m, this.camera);
    const hits = this.ray.intersectObjects(this.objPuntos);
    if (hits.length && this.onSeleccion) this.onSeleccion(hits[0].object.userData.trazo, hits[0].index);
  }

  // el gizmo mueve el cursor o un punto seleccionado
  moverCursorA(p) { this.cursor.position.set(...p); }
  posCursor() { const v = this.cursor.position; return [v.x, v.y, v.z]; }
  _movido() { if (this.onCursor) this.onCursor(this.posCursor()); }
  colorCursor(ok) { this.cursor.material.color.setHex(ok ? 0xffc84a : 0xff5a5a); }

  // ---- extras ----
  limpiarExtra(tag) {
    for (const o of [...this.capaExtra.children]) if (!tag || o.userData.tag === tag) this.capaExtra.remove(o);
  }
  agregarExtra(obj, tag) { obj.userData.tag = tag; this.capaExtra.add(obj); }

  vista(nombre) {
    const v = { frente: [480, 0, 140], arriba: [100, -1, 520], iso: [430, -330, 330], lado: [100, -480, 150] }[nombre];
    this.camera.position.set(...v);
    this.controls.target.set(nombre === 'arriba' ? 100 : 90, 0, nombre === 'arriba' ? 0 : 110);
    this.controls.update();
  }
}
