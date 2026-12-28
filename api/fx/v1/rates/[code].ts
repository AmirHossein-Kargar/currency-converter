import { errorResponse, proxyNetArz } from '../../../../server/netarz.ts'

export default {
  fetch(request: Request) {
    const pathname = new URL(request.url).pathname
    const match = pathname.match(/\/v1\/rates\/([A-Za-z]{3})$/)
    if (!match?.[1]) {
      return errorResponse(404, 'invalid_request', 'این مسیر API مجاز نیست.')
    }
    return proxyNetArz(request, `/v1/rates/${match[1].toUpperCase()}`)
  },
}
