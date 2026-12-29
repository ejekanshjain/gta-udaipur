import * as THREE from 'three'
import type { Game } from './game'
import type { Blip } from './store'

const VERT = /* glsl */ `
varying vec2 vUv; varying float vFace;
void main() {
  vUv = uv;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vFace = dot(normalize(normalMatrix * normal), normalize(p.xyz));
  gl_Position = projectionMatrix * p;
}`
const RING = /* glsl */ `
varying vec2 vUv; varying float vFace; uniform vec3 color; uniform float time;
void main() {
  // Smooth light with no pattern, so it never reads as a painted block: a bright ring, and a haze that thins upward.
  float ray = 0.85 + 0.15 * sin(vUv.x * 62.8 + time * 0.7) * sin(vUv.x * 25.1 - time * 0.4);
  float up = max(0.0, vUv.y - 0.06);
  // The sides dissolve, so the column has no outline.
  float side = smoothstep(0.0, 0.7, abs(vFace));
  gl_FragColor = vec4(color, 0.3 * pow(1.0 - vUv.y, 2.6) * ray * side + (0.6 + 0.12 * sin(time * 2.4)) * exp(-up * 34.0) * (0.3 + 0.7 * side));
}`

interface Follow {
  at: THREE.Vector3
  kind: Blip['kind']
  label: string
  arrow: THREE.Mesh
  id: string
}

const COLORS: Partial<Record<Blip['kind'], string>> = {
  enemy: '#ff3b2f',
  objective: '#ffc93c',
  friend: '#4fc3f7',
  mission: '#ffb347'
}

/** Beacons on the ground, arrows over heads, and the blips that go with them. */
export class Markers {
  readonly group = new THREE.Group()
  private readonly follows = new Set<Follow>()
  private readonly beacons = new Set<THREE.Mesh>()
  private readonly time = { value: 0 }
  private readonly column = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0)
  private readonly cone = new THREE.ConeGeometry(0.17, 0.38, 4).rotateX(Math.PI)
  private next = 0

  constructor(private readonly g: Game) {}

  /** The light of a beacon. */
  glow(color: string) {
    return new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: RING,
      uniforms: { color: { value: new THREE.Color(color).multiplyScalar(1.4) }, time: this.time },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    })
  }

  /** Lights a column at a place. from is a height just above the floor, for places with several. Returns a function that puts it out. */
  beacon(x: number, z: number, radius: number, color = '#ffb02e', from?: number) {
    const m = new THREE.Mesh(this.column, this.glow(color))
    const wet = this.g.world.shoreAt(x, z) < 0
    const y = wet ? this.g.world.waterLevel(x, z) : this.g.surface(x, z, from)
    m.position.set(x, y - 0.1, z)
    m.scale.set(radius * 0.85, 1.7 + radius * 0.2, radius * 0.85)
    // On a slope the ring leans with the ground, so it neither floats nor sinks.
    if (!wet) {
      const at = (dx: number, dz: number) => this.g.surface(x + dx, z + dz, from)
      const lean = new THREE.Vector3(at(-1, 0) - at(1, 0), 2, at(0, -1) - at(0, 1)).normalize()
      if (lean.y > 0.93) m.quaternion.setFromUnitVectors(m.up, lean)
    }
    m.renderOrder = 5
    m.layers.set(1)
    this.beacons.add(m)
    this.group.add(m)
    return () => {
      if (!this.beacons.delete(m)) return
      this.group.remove(m)
      ;(m.material as THREE.Material).dispose()
    }
  }

  /** Keeps an arrow and a blip on a moving point. Without a label there is no blip. Returns a function that removes them. */
  follow(at: THREE.Vector3, kind: Blip['kind'], label: string, through = false) {
    const c = new THREE.Color(COLORS[kind] ?? '#ffc93c').multiplyScalar(1.8)
    const arrow = new THREE.Mesh(this.cone, new THREE.MeshBasicMaterial({ color: c, fog: false }))
    arrow.layers.set(1)
    // The arrow over your goal shows through houses, or a lane's bend hides where to go. So do some other marks.
    if (through || kind === 'objective') {
      ;(arrow.material as THREE.Material).depthTest = false
      arrow.renderOrder = 9
    }
    this.group.add(arrow)
    const f: Follow = { at, kind, label, arrow, id: `follow-${this.next++}` }
    this.follows.add(f)
    return () => {
      if (!this.follows.delete(f)) return
      this.group.remove(arrow)
      ;(arrow.material as THREE.Material).dispose()
    }
  }

  /** Whether a mission arrow points at this vehicle as the one to get in. */
  wants(at: THREE.Vector3) {
    for (const f of this.follows) if (f.at === at && f.kind === 'objective') return true
    return false
  }

  update(dt: number) {
    this.time.value += dt
    const eye = this.g.view.camera.position
    for (const f of this.follows) {
      // Small up close and still easy to spot from afar. In a fight the health bars take over.
      const d = eye.distanceTo(f.at)
      const far = f.kind === 'objective' || !f.label ? THREE.MathUtils.clamp(d / 8, 0.7, 9) : 0
      f.arrow.scale.setScalar(Math.max(far, THREE.MathUtils.clamp(d / 24, 0.45, 2.2)))
      f.arrow.visible = f.kind !== 'enemy' || d > 12
      // A large arrow far away hangs higher, so its tip still ends above the roof of a bus.
      const up = 2.35 + Math.max(0, f.arrow.scale.y - 1) * 0.2
      f.arrow.position.set(f.at.x, f.at.y + up + Math.sin(this.time.value * 3) * 0.08, f.at.z)
      f.arrow.rotation.y = this.time.value * 1.6
    }
  }

  *blips(): Iterable<Blip> {
    for (const f of this.follows) {
      if (!f.label) continue
      yield {
        id: f.id,
        x: f.at.x,
        z: f.at.z,
        kind: f.kind,
        label: f.label,
        pinned: f.kind !== 'enemy'
      }
    }
  }

  clear() {
    for (const f of [...this.follows]) {
      this.follows.delete(f)
      this.group.remove(f.arrow)
    }
    for (const b of [...this.beacons]) {
      this.beacons.delete(b)
      this.group.remove(b)
    }
  }
}
