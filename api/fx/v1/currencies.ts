import { proxyNetArz } from '../../../server/netarz.ts'

export default {
  fetch(request: Request) {
    return proxyNetArz(request, '/v1/currencies')
  },
}
