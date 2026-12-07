// 엑셀 숫자 셀을 한국어 Excel 이 셀에 보여 주는 문자열로 바꾼다. 서식 계산은 SheetJS(SSF)에 맡기고,
// SSF 가 영어로만 처리하는 한국어 요일·월·오전/오후와 지역에 따라 달라지는 기본 서식만 여기서 고친다.
// 지역(OS 설정)에 따라 달라지는 서식은 한국어 Windows Excel 의 표시를 따른다. Mac Excel 은 날짜를 2026.12.8 처럼 보여 준다.
import { SSF } from 'xlsx'

// 엑셀 파일에 정의 없이 번호만 저장되는 한국어 기본 서식이다(한국어 Excel 이 31, 32번 등을 이렇게 저장한다).
// 표는 excelize 의 ko-kr 기본 서식표와 같다. SheetJS 는 이 번호들을 미국식 m/d/yy 로 보여 준다.
export const KOREAN_BUILTIN_FORMATS = {
  27: 'yyyy"年" mm"月" dd"日"',
  28: 'mm-dd',
  29: 'mm-dd',
  30: 'mm-dd-yy',
  31: 'yyyy"년" mm"월" dd"일"',
  32: 'h"시" mm"분"',
  33: 'h"시" mm"분" ss"초"',
  34: 'yyyy-mm-dd',
  35: 'yyyy-mm-dd',
  36: 'yyyy"年" mm"月" dd"日"',
  50: 'yyyy"年" mm"月" dd"日"',
  51: 'mm-dd',
  52: 'yyyy-mm-dd',
  53: 'yyyy-mm-dd',
  54: 'mm-dd',
  55: 'yyyy-mm-dd',
  56: 'yyyy-mm-dd',
  57: 'yyyy"年" mm"月" dd"日"',
  58: 'mm-dd',
}

// SheetJS 기본표에 미국식(또는 대만식)으로 들어 있는 번호의 한국어 표시. 키는 SheetJS 가 셀에 붙이는 서식 문자열이다.
const LOCALE_DEPENDENT_FORMATS = {
  'm/d/yy': 'yyyy-mm-dd', // 14번(간단한 날짜). 날짜를 입력하면 이 서식이 붙는다.
  'm/d/yy h:mm': 'yyyy-mm-dd h:mm', // 22번
  '"上午/下午 "hh"時"mm"分"ss"秒 "': 'yyyy-mm-dd', // 56번
}

// 시스템 자세한 날짜·시간([$-F800], [$-F400])의 한국어 Windows 표시
const SYSTEM_LONG_DATE = '[$-412]yyyy"년" m"월" d"일" dddd'
const SYSTEM_LONG_TIME = '[$-412]AM/PM h:mm:ss'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// [$기호-로캘] 형태의 통화·로캘 표시
const LOCALE_TAG = /^\[\$([^\]-]*)(?:-([^\]]*))?\]$/
const DBNUM_TAG = /^\[DBNum\d\]$/i

// 로캘은 LCID(16진수, 아래 16비트가 0x0412) 또는 ko, ko-KR 로 적힌다.
const isKoreanLocale = (locale) => {
  if (!locale) return false
  if (/^ko(-kr)?$/i.test(locale)) return true
  return /^[0-9a-f]+$/i.test(locale) && (parseInt(locale, 16) & 0xffff) === 0x0412
}

const isSystemDate = (locale) => /^(f800|x-sysdate)$/i.test(locale ?? '')
const isSystemTime = (locale) => /^(f400|x-systime)$/i.test(locale ?? '')

const quote = (text) => `"${text.replaceAll('"', '')}"`

// 서식 문자열을 토큰으로 나눈다. 따옴표 안 글자, \ 뒤 글자, _ 와 * 뒤 글자, [ ] 묶음은 서식 기호로 보지 않는다.
const tokenize = (format) => {
  const tokens = []
  let index = 0
  while (index < format.length) {
    const char = format[index]
    if (char === '"') {
      const end = format.indexOf('"', index + 1)
      const stop = end === -1 ? format.length : end + 1
      tokens.push({ type: 'literal', text: format.slice(index, stop) })
      index = stop
    } else if (char === '\\' || char === '_' || char === '*') {
      tokens.push({ type: 'literal', text: format.slice(index, index + 2) })
      index += 2
    } else if (char === '[') {
      const end = format.indexOf(']', index)
      const stop = end === -1 ? format.length : end + 1
      tokens.push({ type: 'bracket', text: format.slice(index, stop) })
      index = stop
    } else if (/^AM\/PM/i.test(format.slice(index, index + 5))) {
      tokens.push({ type: 'ampm', text: format.slice(index, index + 5) })
      index += 5
    } else if (/^A\/P/i.test(format.slice(index, index + 3))) {
      tokens.push({ type: 'ampm', text: format.slice(index, index + 3) })
      index += 3
    } else if (/[adm]/i.test(char)) {
      let end = index + 1
      while (end < format.length && format[end].toLowerCase() === char.toLowerCase()) end += 1
      tokens.push({ type: char.toLowerCase(), text: format.slice(index, end) })
      index = end
    } else {
      tokens.push({ type: 'literal', text: char })
      index += 1
    }
  }
  return tokens
}

const readLocaleTags = (tokens) => {
  const tags = tokens
    .filter((token) => token.type === 'bracket')
    .map((token) => token.text.match(LOCALE_TAG))
    .filter(Boolean)
  return {
    korean: tags.some((match) => isKoreanLocale(match[2])),
    systemDate: tags.some((match) => isSystemDate(match[2])),
    systemTime: tags.some((match) => isSystemTime(match[2])),
  }
}

// 한국어로 바꿀 부분을 따옴표 글자로 바꾼 서식과, SSF 결과에서 오전/오후로 바꿀 AM/PM 개수를 돌려준다.
const localize = (tokens, korean, date) => {
  let ampmCount = 0
  const text = tokens
    .map((token) => {
      switch (token.type) {
        case 'bracket': {
          if (DBNUM_TAG.test(token.text)) return ''
          const match = token.text.match(LOCALE_TAG)
          if (!match) return token.text
          // SSF 는 기호 없는 [$-412] 를 $ 로 보여 주므로 기호만 글자로 남긴다.
          return match[1] ? quote(match[1]) : ''
        }
        case 'a':
          if (token.text.length < 3 || !date) return token.text
          return quote(token.text.length === 3 ? WEEKDAYS[date.q] : `${WEEKDAYS[date.q]}요일`)
        case 'd':
          if (!korean || token.text.length < 3 || !date) return token.text
          return quote(token.text.length === 3 ? WEEKDAYS[date.q] : `${WEEKDAYS[date.q]}요일`)
        case 'm':
          if (!korean || token.text.length < 3 || !date) return token.text
          return quote(token.text.length === 5 ? String(date.m)[0] : `${date.m}월`)
        case 'ampm':
          if (!korean) return token.text
          ampmCount += 1
          return 'AM/PM'
        default:
          return token.text
      }
    })
    .join('')
  return { text, ampmCount }
}

const toKoreanMeridiem = (text, count) => {
  let remaining = count
  return text.replace(/AM|PM/g, (meridiem) => {
    if (remaining === 0) return meridiem
    remaining -= 1
    return meridiem === 'AM' ? '오전' : '오후'
  })
}

/**
 * 숫자 셀 값을 서식이 적용된 표시 문자열로 바꾼다.
 * @param {string | undefined} format 셀의 서식 문자열. 없으면 일반 서식으로 본다
 * @param {number} value 셀의 원시 값(날짜는 일련번호)
 * @param {{ date1904?: boolean }} options 통합 문서의 1904 날짜 체계 사용 여부
 */
export const formatExcelNumber = (format, value, { date1904 = false } = {}) => {
  let source = LOCALE_DEPENDENT_FORMATS[format] ?? format ?? 'General'
  let tokens = tokenize(source)
  const tags = readLocaleTags(tokens)
  if (tags.systemDate || tags.systemTime) {
    source = tags.systemDate ? SYSTEM_LONG_DATE : SYSTEM_LONG_TIME
    tokens = tokenize(source)
  }

  const korean = tags.korean || tags.systemDate || tags.systemTime
  const date = SSF.parse_date_code(value, { date1904 })
  const { text, ampmCount } = localize(tokens, korean, date)

  // 일반 서식은 12자리 이상이면 지수(2.02412E+11)로 보여 자릿수를 잃는다. 학번·계좌번호가 깨지지 않게 정수는 모든 자리를 쓴다.
  if (/^general$/i.test(text.trim()) && Number.isSafeInteger(value)) return String(value)

  const formatted = SSF.format(text, value, { date1904 })
  return ampmCount > 0 ? toKoreanMeridiem(formatted, ampmCount) : formatted
}
