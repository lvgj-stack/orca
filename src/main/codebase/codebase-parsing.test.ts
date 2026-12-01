import { describe, expect, it } from 'vitest'
import { parseCodebaseHosts } from '../../shared/codebase/codebase-credentials'
import { parseCodebaseTokenCommandOutput } from './codebase-auth'
import { parseCodebaseRemoteUrl } from './repository-ref'

describe('parseCodebaseRemoteUrl', () => {
  it('maps every remote spelling of one repository to the same web origin and path', () => {
    const expected = {
      host: 'code.example.com',
      path: 'group/sub/repo',
      webBaseUrl: 'https://code.example.com'
    }
    for (const remote of [
      'git@code.example.com:group/sub/repo.git',
      'code.example.com:group/sub/repo',
      'ssh://git@code.example.com/group/sub/repo.git',
      'https://code.example.com/group/sub/repo.git/',
      'https://user@CODE.example.com/group/sub/repo'
    ]) {
      expect(parseCodebaseRemoteUrl(remote)).toEqual(expected)
    }
    expect(parseCodebaseRemoteUrl('git@github.com:owner/repo.git')).toBeNull()
    expect(parseCodebaseRemoteUrl('https://code.example.com/repo-without-group')).toBeNull()
    expect(parseCodebaseRemoteUrl('file:///tmp/group/repo')).toBeNull()
  })
})

describe('parseCodebaseTokenCommandOutput', () => {
  it('extracts the token from raw or JSON output and rejects prose', () => {
    expect(parseCodebaseTokenCommandOutput('  abc.def-ghi\n')).toBe('abc.def-ghi')
    expect(parseCodebaseTokenCommandOutput('warning: cached\nabc123\n')).toBe('abc123')
    expect(parseCodebaseTokenCommandOutput('{"status":"success","data":{"jwt":"j.w.t"}}')).toBe(
      'j.w.t'
    )
    expect(parseCodebaseTokenCommandOutput('{"access_token":"pat_1"}')).toBe('pat_1')
    expect(parseCodebaseTokenCommandOutput('{"status":"error"}')).toBeNull()
    expect(parseCodebaseTokenCommandOutput('please log in first')).toBeNull()
    expect(parseCodebaseTokenCommandOutput('')).toBeNull()
  })
})

describe('parseCodebaseHosts', () => {
  it('normalizes pasted hosts, URLs and remotes into unique lowercase hosts', () => {
    expect(
      parseCodebaseHosts(
        'Code.Example.com, https://code.example.com/x\ngit@other.example.org:a/b localhost'
      )
    ).toEqual(['code.example.com', 'other.example.org'])
  })
})
