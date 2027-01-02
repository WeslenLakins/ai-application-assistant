import { useNavigate } from "react-router-dom";
import { getAuth, signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase.config";
import { toast } from "react-toastify";
import googleIcon from "../assets/svg/googleIcon.svg";
import { useDispatch } from "react-redux";
import { signInSuccess, reset } from "../features/auth/authSlice";
import authService from "../features/auth/authService";

function OAuth() {
	const navigate = useNavigate();
	const dispatch = useDispatch();

	const onGoogleClick = async () => {
		try {
			const auth = getAuth();
			const provider = new GoogleAuthProvider();
			const result = await signInWithPopup(auth, provider);
			const { user } = result;

			const userData = {
				email: user.email,
				name: user.displayName,
				isAdmin: false,
				isOAuth: true,
			};

			const docRef = doc(db, "users", user.uid);
			const docSnap = await getDoc(docRef);
			const isNewUser = !docSnap.exists();

			if (isNewUser) {
				await setDoc(docRef, {
					...userData,
					createdAt: serverTimestamp(),
				});
			}

			const backendResponse = await authService.oauthSignIn(userData);

			if (backendResponse) {
				dispatch(signInSuccess({ user: backendResponse }));
				navigate(isNewUser ? "/dashboard" : "/");
			} else {
				throw new Error("Backend sign-in or user creation failed");
			}
		} catch (error) {
			toast.error(error.message || "Could not sign in with Google");
			dispatch(reset());
		}
	};

	return (
		<button type='button' className='oauth-btn' onClick={onGoogleClick}>
			<img src={googleIcon} alt='' aria-hidden='true' />
			<span>Continue with Google</span>
		</button>
	);
}

export default OAuth;
