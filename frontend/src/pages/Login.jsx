import { useState, useEffect } from "react";
import { toast } from "react-toastify";
import { Link, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { login, reset } from "../features/auth/authSlice";
import Spinner from "../components/Spinner";
import { track } from "@vercel/analytics";
import OAuth from "../components/OAuth";

function Login() {
	const [formData, setFormData] = useState({
		email: "",
		password: "",
	});

	const { email, password } = formData;

	const dispatch = useDispatch();
	const navigate = useNavigate();

	const { user, isLoading, isError, isSuccess, message } = useSelector(
		(state) => state.auth
	);

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}

		// Redirect if logged in
		if (isSuccess && user) {
			navigate("/");
		}

		// Cleanup function to reset auth state when component unmounts
		return () => {
			dispatch(reset());
		};
	}, [isError, isSuccess, isLoading, message, user, navigate, dispatch]);

	const onChange = (e) => {
		setFormData((prevState) => ({
			...prevState,
			[e.target.name]: e.target.value,
		}));
	};

	const onSubmit = (e) => {
		e.preventDefault();

		const userData = {
			email,
			password,
		};

		// Track the 'Signin' event without custom data
		track("Signin");
		dispatch(login(userData));
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='auth-page'>
			<div className='auth-card'>
				<div className='auth-header'>
					<h1>Welcome back</h1>
					<p>Sign in to access your saved cover letters, resumes, and tools.</p>
				</div>

				<form className='auth-form' onSubmit={onSubmit}>
					<div className='ui-field'>
						<label className='ui-label' htmlFor='email'>
							Email address
						</label>
						<input
							type='email'
							className='ui-input'
							id='email'
							name='email'
							value={email}
							onChange={onChange}
							placeholder='you@example.com'
							autoComplete='email'
							required
						/>
					</div>

					<div className='ui-field'>
						<label className='ui-label' htmlFor='password'>
							Password
						</label>
						<input
							type='password'
							className='ui-input'
							id='password'
							name='password'
							value={password}
							onChange={onChange}
							placeholder='Enter your password'
							autoComplete='current-password'
							required
						/>
					</div>

					<button
						type='submit'
						className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'>
						Sign In
					</button>
				</form>

				<div className='auth-divider'>or continue with</div>

				<OAuth />

				<p className='auth-footer'>
					Don&apos;t have an account?{" "}
					<Link to='/register' className='auth-link'>
						Sign up free
					</Link>
				</p>
			</div>
		</div>
	);
}

export default Login;
