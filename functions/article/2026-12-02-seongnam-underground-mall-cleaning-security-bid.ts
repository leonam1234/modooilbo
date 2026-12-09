// 이 종료 공고는 과거에 캐시된 HTML보다 명시적인 영구 삭제 응답을 우선한다.
export const onRequest: PagesFunction = ({ request }) => {
  const message = '이 입찰 공고 기사는 게시가 종료되었습니다.';
  return new Response(request.method === 'HEAD' ? null : message, {
    status: 410,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
};
