import { _r, isZeppOS1, isZeppOS2 } from './platform.ts'

let nativeBle: ZosBleModule | null = null

if (isZeppOS1()) {
  nativeBle = hmBle
} else if (isZeppOS2()) {
  nativeBle = _r('@zos/ble')
}

export { nativeBle }
