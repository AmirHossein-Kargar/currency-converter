import { errorResponse, proxyEzRate } from '../../../../server/ezrate.ts'

export default {
  fetch(request: Request) {
    const pathname = new URL(request.url).pathname
    const match = pathname.match(/\/v1\/rates\/([A-Za-z0-9]{2,10})$/)
    if (!match?.[1]) {
      return errorResponse(404, 'invalid_request', 'این مسیر API مجاز نیست.')
    }
    return proxyEzRate(request, `/v1/rates/${match[1].toUpperCase()}`)
  },
}
