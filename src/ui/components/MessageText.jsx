// [담당: 곽수호] 답변의 표·목록·코드와 제목을 읽기 쉽게 표시한다.
import { memo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const plugins = [remarkGfm]
const components = {
  table: ({ children }) => <div className="overflow-x-auto"><table>{children}</table></div>,
  // AI가 쓴 주소를 자동으로 조회하거나 외부 이미지를 불러오지 않는다.
  img: ({ alt }) => <span>{alt}</span>,
  a: ({ href, children }) => /^https?:\/\//i.test(href || '')
    ? <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> : <span>{children}</span>,
}

export const MessageText = memo(function MessageText({ text }) {
  return <div className="answer">
    <Markdown remarkPlugins={plugins} components={components} skipHtml>{String(text || '')}</Markdown>
  </div>
})
