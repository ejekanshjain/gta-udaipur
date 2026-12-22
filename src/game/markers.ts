import * as THREE from 'three'
import type { Game } from './game'
import type { Blip } from './store'

const VERT =
  'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const RING = /* glsl */ `
varying vec2 vUv; uniform vec3 color; uniform float time;
void main() {
  // A soft column of light with leheriya stripes that rise.
  float fade = pow(1.0 - vUv.y, 2.2);
  float wave = 0.65 + 0.35 * sin(vUv.y * 26.0 - time * 3.5 + sin(vUv.x * 50.0) * 1.2);
  gl_FragColor = vec4(color * (0.9 + wave), fade * wave * 0.5);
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

  /** Lights a column at a place. Returns a function that puts it out. */
  beacon(x: number, z: number, radius: number, color = '#ffb02e') {
    const m = new THREE.Mesh(
      this.column,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: RING,
        uniforms: { color: { value: new THREE.Color(color).multiplyScalar(1.4) }, time: this.time },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    )
    const wet = this.g.world.shoreAt(x, z) < 0
    const y = wet ? this.g.world.waterLevel(x, z) : this.g.surface(x, z)
    m.position.set(x, y - 0.1, z)
    m.scale.set(radius * 0.85, 3 + radius * 0.35, radius * 0.85)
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

  /** Keeps an arrow and a blip on a moving point. Returns a function that removes them. */
  follow(at: THREE.Vector3, kind: Blip['kind'], label: string) {
    const c = new THREE.Color(COLORS[kind] ?? '#ffc93c').multiplyScalar(1.8)
    const arrow = new THREE.Mesh(this.cone, new THREE.MeshBasicMaterial({ color: c, fog: false }))
    arrow.layers.set(1)
    this.group.add(arrow)
    const f: Follow = { at, kind, label, arrow, id: `follow-${this.next++}` }
    this.follows.add(f)
    return () => {
      if (!this.follows.delete(f)) return
      this.group.remove(arrow)
      ;(arrow.material as THREE.Material).dispose()
    }
  }

  update(dt: number) {
    this.time.value += dt
    for (const f of this.follows) {
      f.arrow.position.set(f.at.x, f.at.y + 2.35 + Math.sin(this.time.value * 3) * 0.08, f.at.z)
      f.arrow.rotation.y = this.time.value * 1.6
    }
  }

  *blips(): Iterable<Blip> {
    for (const f of this.follows)
      yield {
        id: f.id,
        x: f.at.x,
        z: f.at.z,
        kind: f.kind,
        label: f.label,
        pinned: f.kind !== 'enemy'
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
