import { proxyEzRate } from '../../../server/ezrate.ts'

export default {
  fetch(request: Request) {
    return proxyEzRate(request, '/v1/currencies')
  },
}
