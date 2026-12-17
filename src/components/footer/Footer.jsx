import { Link } from 'react-router-dom'
import './Footer.css'

export default function Footer() {
  return (
    <footer className='footer'>
      <Link to='/privacy' className='footer__link'>
        개인정보처리방침
      </Link>
      <span className='footer__divider'>|</span>
      <Link to='/terms' className='footer__link'>
        이용약관
      </Link>
    </footer>
  )
}
