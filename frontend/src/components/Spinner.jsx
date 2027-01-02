function Spinner() {
	return (
		<div className='ui-spinner-wrap' role='status' aria-live='polite'>
			<div className='ui-spinner' aria-hidden='true' />
			<span className='sr-only' style={{ fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
				Loading...
			</span>
		</div>
	);
}

export default Spinner;
