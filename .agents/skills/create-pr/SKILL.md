---
name: create-pr
description: 사용자가 "PR 만들어줘", "PR 생성", "풀 리퀘스트 올려줘"라고 요청하면 서브 에이전트에 위임해 GitHub PR을 생성한다. 대상 저장소에 따라 한국어 또는 영어 본문 템플릿을 선택한다.
---

# GitHub PR 생성

## 메인 에이전트

서브 에이전트 하나를 생성하고 이 파일의 경로, 저장소 작업 경로, 사용자의 요청 원문을 전달한다. **서브 에이전트 역할로 실행**하도록 지시하고, 지정된 대상 저장소·브랜치·초안 여부 및 확인된 테스트 결과가 있으면 함께 전달한다.

서브 에이전트가 반환한 PR 링크와 상태를 사용자에게 보고한다. 동일 PR의 생성 명령은 서브 에이전트만 실행한다. 위임 도구를 사용할 수 없으면 그 제한을 보고한다.

## 서브 에이전트

이미 위임받은 서브 에이전트라면 아래 절차를 직접 수행한다. **사용자의 PR 생성 요청을 필요한 브랜치 푸시와 PR 생성의 승인으로 간주하고 별도 승인을 요청하지 않는다.**

1. **범위 확인.** `git status --short --branch`, `git remote -v`, `gh repo view --json nameWithOwner,defaultBranchRef`로 작업 상태와 대상을 확인한다. 사용자가 지정한 대상과 브랜치를 우선하며, 지정이 없으면 확인한 GitHub 기본 브랜치를 base로, 현재 작업 브랜치를 head로 사용한다. 포크의 head와 base 저장소가 다르면 저장소와 소유자를 명시한다.
2. **변경사항 확인.** base를 fetch하고 base의 원격 추적 ref와 head를 `git diff <base-ref>...<head>`, `git log <base-ref>..<head> --oneline`으로 비교한다. PR에 포함할 미커밋 변경의 범위가 명확하면 프로젝트의 [commit 스킬](../commit/SKILL.md)로 커밋한다. base에서 작업 중이면 포함할 변경으로 별도 head 브랜치를 만든다. 관련 없는 변경은 그대로 둔다. base나 포함 범위가 모호하거나 커밋할 변경과 비교 차이가 모두 없으면 구체적인 이유를 반환한다.
3. **기존 PR 확인 및 본문 작성.** 대상 저장소에서 동일한 head와 base의 열려 있는 PR이 있으면 기존 링크를 반환한다. 새 PR의 제목과 본문은 확인한 diff 및 커밋을 바탕으로 작성한다. PR의 base가 속한 GitHub 저장소의 `nameWithOwner`로 본문 템플릿을 선택하고, 제목도 같은 언어로 작성한다.
   - `devbrother2024/react-component-generator-261211`에는 [한국어 본문](references/pr-template.ko.md)을 사용한다.
   - 그 외 모든 저장소에는 [영어 본문](references/pr-template.en.md)을 사용한다.

   자리표시자를 실제 내용으로 바꾸고 적용할 내용이 없는 선택 항목은 삭제한다. 테스트는 확인된 실행 결과만 적고, 실행 기록이 없으면 미실행으로 표시한다. 확인된 이슈가 있으면 연결한다. 화면 변경에 공유 가능한 캡처가 있으면 첨부한다.
4. **푸시 및 생성.** 변경을 검토한 head 브랜치를 해당 원격에 일반 푸시한다. 임시 파일에 완성한 Markdown을 기록한 뒤 `gh pr create --repo <owner/repo> --base <base> --head <head> --title <title> --body-file <file>`로 생성한다. 포크의 head는 `<owner>:<branch>`로 지정한다. 사용자가 초안을 요청했으면 `--draft`를 추가한다. 푸시가 거절되면 강제 푸시 없이 원인을 확인한다. 생성 응답이 불명확하면 재시도 전에 동일 head/base의 PR이 이미 생성됐는지 확인한다.
5. **결과 검증.** `gh pr view <URL> --json number,title,url,baseRefName,headRefName,state,isDraft`로 확인한 결과를 메인 에이전트에 반환한다. 이미 열려 있던 PR인지 새로 생성한 PR인지 구분한다.
