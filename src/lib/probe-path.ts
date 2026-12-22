const PROBE_PATTERNS = [
  /^\/\.env(?:$|[./])/i,
  /^\/\.git(?:$|\/)/i,
  /^\/\.aws(?:$|\/)/i,
  /^\/\.ssh(?:$|\/)/i,
  /^\/wp-admin(?:$|\/)/i,
  /^\/wp-login/i,
  /^\/xmlrpc\.php$/i,
  /^\/phpmyadmin(?:$|\/)/i,
  /^\/adminer(?:$|\/)/i,
  /^\/actuator(?:$|\/)/i,
  /^\/server-status$/i,
  /^\/vendor\/phpunit/i,
  /^\/cgi-bin(?:$|\/)/i,
]

/** 설정 파일·관리 도구를 찾는 요청인지 본다. 쿼리는 보지 않는다. */
export function isProbePath(pathname: string): boolean {
  const path = pathname.split("?")[0] ?? pathname
  if (path.includes("..")) return true
  return PROBE_PATTERNS.some((pattern) => pattern.test(path))
}
