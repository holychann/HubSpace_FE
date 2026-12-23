// 서비스 관리 API 와 화면 주소의 쿼리. 브라우저 전역에 기대지 않아 node --test 로 검사한다.

// 쿼리를 config.params 가 아니라 주소에 붙인다. 로컬 미리보기가 주소만 받기 때문이다. 값이 없는 항목은 붙이지 않는다.
export const withQuery = (path, query) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, value)
  }
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

// 화면 주소의 페이지는 1부터 센다. 서버가 숫자로 읽지 못하는 값은 400 이 되므로 고쳐 쓴 주소는 첫 페이지로 본다.
export const getPageParam = (value) => (/^[1-9]\d{0,5}$/.test(value ?? '') ? Number(value) : 1)

// 상세 주소의 ID. 숫자가 아닌 값으로 부르면 서버가 400 을 주므로, 부르지 않고 찾을 수 없다고 안내한다.
export const isIdParam = (value) => /^[0-9]{1,19}$/.test(value ?? '')
