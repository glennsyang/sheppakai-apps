# Turns `fallow audit --format json` into GitHub warnings for the problems a PR introduces. Fallow's
# own `github-annotations` format also warns about every older problem in the files it touches.
# Older functions that got worse are only in the job summary.

# Workflow commands need these escaped, or text from the PR could start a command of its own.
def esc: gsub("%"; "%25") | gsub("\r"; "%0D") | gsub("\n"; "%0A");
def esc_property: esc | gsub(":"; "%3A") | gsub(","; "%2C");

def warning($path; $line; $title; $message):
	"::warning file=\($path | esc_property),line=\($line // 1),title=\($title | esc_property)::\($message | esc)";

[
	(.health.findings[]?.details
		| select(.introduced == true)
		| warning(.path; .line; "Complex function";
			"\(.name // "This code") is hard to follow (cyclomatic \(.cyclomatic // "-"), cognitive \(.cognitive // "-")).")),
	(.duplication.findings[]?.details
		| select(.introduced == true)
		| .instances as $copies
		| $copies[0]
		| warning(.file; .start_line; "Duplicated code";
			"Copies: " + ([$copies[] | "\(.file):\(.start_line)-\(.end_line)"] | join(", ")))),
	(.diff_risk.findings[]?
		| select(.introduced == true)
		| warning(.path; .line; .rule; .message))
]
| unique[]
