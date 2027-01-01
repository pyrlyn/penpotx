package ci

import (
	"github.com/pyrlyn/ci/pipeline"
	shared "github.com/pyrlyn/ci/steps"
)

// A pull request starts CI once, when it is opened or marked ready for review; drafts and later
// pushes start nothing. Comment `/ci` or `run ci` on the pull request to run it for the last commit
// (ci-command.yml). GitHub does not count such a run on the pull request, so `manual-result` copies
// its result to the commit.
workflows: ci: {
	name: "CI"
	on: {
		push: branches:      ["main"]
		pull_request: types: pipeline.#PullRequestTypes
		workflow_dispatch: null
	}
	permissions: contents: "read"

	// A push gets its own group, so every commit on main has a result.
	concurrency: pipeline.#Concurrency & {#push: "sha", "cancel-in-progress": "${{ github.event_name != 'push' }}"}
	jobs: {
		workflows: pipeline.#Generated & {#stopRun: true}
		check: {
			name:              "Check and build"
			if:                pipeline.#NotDraft
			"runs-on":         "ubuntu-latest"
			"timeout-minutes": 15
			permissions:       pipeline.#StopPermissions
			steps: [{
				uses: shared.#Actions.checkout.ref
				with: "persist-credentials": false
			}, shared.#MiseInstall & {
				// Versions come from mise.toml. The automation CLIs it also lists are not needed here.
				with: install_args: "node pnpm"
			}, {
				run: "pnpm install --frozen-lockfile"
			}, {
				run: "pnpm check"
			}, {
				run: "pnpm build"
			}, pipeline.#StopRun]
		}
		"manual-result": pipeline.#ManualResult & {needs: ["workflows", "check"]}
	}
}
