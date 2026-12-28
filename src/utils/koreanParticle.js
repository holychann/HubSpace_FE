// 운영자가 정한 항목 이름 뒤에 붙일 조사. 브라우저 전역에 기대지 않아 node --test 로 검사한다.

const OPENING_BRACKETS = { ')': '(', ']': '[' }

// 끝에 붙은 괄호 설명을 건너뛴 마지막 글자. 여는 짝이 없는 괄호로 끝나면 빈 문자열을 돌려준다.
// 항목 이름이 길어도 느려지지 않게 끝에서 앞으로 한 번만 훑는다.
const getLastCharBeforeNotes = (text) => {
  const pendingOpenings = []
  for (let i = text.length - 1; i >= 0; i -= 1) {
    const char = text[i]
    if (OPENING_BRACKETS[char]) {
      pendingOpenings.push(OPENING_BRACKETS[char])
    } else if (pendingOpenings.length > 0) {
      if (char === pendingOpenings.at(-1)) pendingOpenings.pop()
    } else if (char.trim()) {
      return char
    }
  }
  return ''
}

// 괄호 설명은 읽지 않는 말이라 괄호 앞 글자의 받침을 본다.
// 영문, 숫자, 기호로 끝나면 읽는 법을 알 수 없어 '을(를)'처럼 둘을 함께 적는다.
const createParticle = (withFinal, withoutFinal) => (name) => {
  // NFKC: 자모가 풀린 한글을 완성형으로, 전각 괄호를 반각으로 맞춘다.
  const lastChar = getLastCharBeforeNotes(name.normalize('NFKC'))
  if (!/[가-힣]/.test(lastChar)) return `${withFinal}(${withoutFinal})`
  return (lastChar.charCodeAt(0) - 0xac00) % 28 === 0 ? withoutFinal : withFinal
}

export const getObjectParticle = createParticle('을', '를')
export const getSubjectParticle = createParticle('이', '가')
