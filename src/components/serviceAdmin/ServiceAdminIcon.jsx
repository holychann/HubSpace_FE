// 서비스 관리 화면의 아이콘(Lucide, 16px). 색은 글자색을 따르고, 뜻은 옆의 글자나 버튼 이름이 전하므로 화면 낭독기에는 숨긴다.
const PATHS = {
  users: [
    'M10.667 14v-1.333A2.667 2.667 0 0 0 8 10H4a2.667 2.667 0 0 0-2.667 2.667V14',
    'M10.667 2.085a2.667 2.667 0 0 1 0 5.163',
    'M14.667 14v-1.333a2.667 2.667 0 0 0-2-2.58',
    'M8.667 4.667a2.667 2.667 0 1 1-5.334 0 2.667 2.667 0 0 1 5.334 0Z',
  ],
  history: [
    'M2 8a6 6 0 1 0 6-6 6.5 6.5 0 0 0-4.493 1.827L2 5.333',
    'M2 2v3.333h3.333',
    'M8 4.667V8l2.667 1.333',
  ],
  search: ['M14 14l-2.893-2.893', 'M12.667 7.333A5.333 5.333 0 1 1 2 7.333a5.333 5.333 0 0 1 10.667 0Z'],
  'arrow-left': ['M8 12.667 3.333 8 8 3.333', 'M12.667 8H3.333'],
  'chevron-left': ['M10 12 6 8l4-4'],
  'chevron-right': ['M6 12l4-4-4-4'],
  copy: [
    'M6.667 5.333h6.666c.737 0 1.334.597 1.334 1.334v6.666c0 .737-.597 1.334-1.334 1.334H6.667a1.333 1.333 0 0 1-1.334-1.334V6.667c0-.737.597-1.334 1.334-1.334Z',
    'M2.667 10.667c-.734 0-1.334-.6-1.334-1.334V2.667c0-.734.6-1.334 1.334-1.334h6.666c.734 0 1.334.6 1.334 1.334',
  ],
}

export default function ServiceAdminIcon({ name, size = 16 }) {
  return (
    <svg
      className='serviceAdmin-icon'
      width={size}
      height={size}
      viewBox='0 0 16 16'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.9'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
    >
      {PATHS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
}
