import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import { register, reset } from "../features/auth/authSlice";
import Spinner from "../components/Spinner";
import { track } from "@vercel/analytics";
import {
	getAuth,
	createUserWithEmailAndPassword,
	updateProfile,
} from "firebase/auth";
import { db } from "../firebase.config";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import OAuth from "../components/OAuth";

function Register() {
	const [formData, setFormData] = useState({
		name: "",
		email: "",
		password: "",
		passwordConfirm: "",
	});

	const { name, email, password, passwordConfirm } = formData;

	const dispatch = useDispatch();
	const navigate = useNavigate();

	const { user, isLoading, isError, isSuccess, message } = useSelector(
		(state) => state.auth
	);

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}

		// Redirect into the product once registration succeeds
		if (isSuccess && user) {
			navigate("/dashboard");
		}

		dispatch(reset());
	}, [isError, isSuccess, user, message, navigate, dispatch]);

	const onChange = (e) => {
		setFormData((prevState) => ({
			...prevState,
			[e.target.name]: e.target.value,
		}));
	};

	const onSubmit = async (e) => {
		e.preventDefault();

		if (password !== passwordConfirm) {
			toast.error("Passwords do not match");
			return;
		}

		try {
			const auth = getAuth();
			const userCredential = await createUserWithEmailAndPassword(
				auth,
				email,
				password
			);
			const firebaseUser = userCredential.user;
			await updateProfile(firebaseUser, { displayName: name });

			const formDataCopy = { ...formData };
			delete formDataCopy.password;
			delete formDataCopy.passwordConfirm;
			formDataCopy.timestamp = serverTimestamp();

			await setDoc(doc(db, "users", firebaseUser.uid), formDataCopy);

			const userData = { name, email, password };
			track("Signup");
			dispatch(register(userData));
		} catch (error) {
			console.error("Error creating user:", error.message);
			toast.error("Error creating account. Please try again.");
		}
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='auth-page'>
			<div className='auth-card'>
				<div className='auth-header'>
					<h1>Create your free account</h1>
					<p>Get started in seconds. No credit card required.</p>
				</div>

				<form className='auth-form' onSubmit={onSubmit}>
					<div className='ui-field'>
						<label className='ui-label' htmlFor='name'>
							Full name
						</label>
						<input
							type='text'
							className='ui-input'
							id='name'
							name='name'
							value={name}
							onChange={onChange}
							placeholder='Jane Doe'
							autoComplete='name'
							required
						/>
					</div>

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
							placeholder='Create a password'
							autoComplete='new-password'
							required
						/>
					</div>

					<div className='ui-field'>
						<label className='ui-label' htmlFor='passwordConfirm'>
							Confirm password
						</label>
						<input
							type='password'
							className='ui-input'
							id='passwordConfirm'
							name='passwordConfirm'
							value={passwordConfirm}
							onChange={onChange}
							placeholder='Re-enter your password'
							autoComplete='new-password'
							required
						/>
					</div>

					<button
						type='submit'
						className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'>
						Create Free Account
					</button>
				</form>

				<div className='auth-divider'>or continue with</div>

				<OAuth />

				<p className='auth-footer'>
					Already have an account?{" "}
					<Link to='/login' className='auth-link'>
						Sign in
					</Link>
				</p>
			</div>
		</div>
	);
}

export default Register;
