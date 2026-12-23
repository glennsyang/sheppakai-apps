// This package's tests can't resolve `$app/forms`; bodies here are plain JSON.
export function deserialize(result: string): unknown {
	return JSON.parse(result);
}
