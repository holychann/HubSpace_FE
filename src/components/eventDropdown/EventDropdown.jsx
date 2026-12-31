import './EventDropdown.css'
import { useCallback, useState } from 'react'
import { Icon } from '../icon/Icon'
import { useDismissableList } from '../../utils/useDismissableList'

export default function EventDropdown({
  columns = [],
  disabled = false,
  value = ['선택', '선택', '선택'],
  onChange,
}) {
  const labels = ['정보 1', '정보 2', '정보 3']
  const [openIndex, setOpenIndex] = useState(null)
  const closeList = useCallback(() => setOpenIndex(null), [])
  // ref 는 열린 칸 하나에만 단다. 다른 칸을 누르면 이 칸이 닫히고 누른 칸이 열린다.
  const { containerRef, toggleRef, closeAndFocusToggle } = useDismissableList(
    openIndex !== null,
    closeList,
  )

  const toggleDropdown = (index) => {
    if (!disabled) setOpenIndex(openIndex === index ? null : index)
  }

  const selectColumn = (index, col) => {
    if (disabled) return

    const newValues = [...value]
    newValues[index] = col
    onChange(newValues)
    closeAndFocusToggle()
  }

  return (
    <div className='eventDropdown-multi'>
      {value.map((val, index) => (
        <div
          key={index}
          ref={openIndex === index ? containerRef : undefined}
          className={`eventDropdown ${disabled ? 'eventDropdown--disabled' : ''}`}
        >
          <div className='eventDropdown__label'>{labels[index]}</div>

          <button
            type='button'
            ref={openIndex === index ? toggleRef : undefined}
            className={`eventDropdown__toggle ${
              val !== '선택' ? 'eventDropdown__toggle--selected' : ''
            }`}
            onClick={() => toggleDropdown(index)}
            disabled={disabled}
            aria-expanded={openIndex === index}
          >
            <div
              className={`eventDropdown__title ${
                val !== '선택' ? 'eventDropdown__title--selected' : ''
              }`}
            >
              {val}
            </div>
            {!disabled && (
              <Icon
                name='detail-field'
                height={4}
                className={`eventDropdown__arrow ${
                  openIndex === index ? 'eventDropdown__arrow--open' : ''
                }`}
              />
            )}
          </button>

          {openIndex === index && (
            <div className='eventDropdown__list'>
              <button
                type='button'
                className='eventDropdown__item eventDropdown__item--empty'
                onClick={() => selectColumn(index, '선택')}
              >
                선택
              </button>
              {columns
                .filter((col) => col !== '선택')
                .filter((col) => !value.some((v, i) => i !== index && v === col))
                .map((col, idx) => (
                  <button
                    type='button'
                    key={idx}
                    className={`eventDropdown__item ${
                      col === val ? 'eventDropdown__item--selected' : ''
                    }`}
                    onClick={() => selectColumn(index, col)}
                  >
                    {col}
                  </button>
                ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
