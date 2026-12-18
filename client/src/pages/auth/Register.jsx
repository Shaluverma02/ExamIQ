import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, UserRound, Mail, Phone, Lock } from 'lucide-react';
import { toast } from 'react-toastify';
import { AuthContext } from '../../context/AuthContext';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import AuthLayout from '../../components/common/AuthLayout';
import DynamicFormRenderer from '../../components/DynamicFormRenderer';
import API, { getApiErrorMessage } from '../../services/api';

const CollegeField = ({ formData, setFormData, publicColleges, error }) => (
  <div className="mb-3">
    <label htmlFor="registration-college" className="form-label">College / Institution *</label>
    <select
      id="registration-college"
      className={`form-select fw-semibold ${error ? 'is-invalid' : ''}`}
      value={formData.collegeId || ''}
      onChange={(e) => {
        const selected = publicColleges.find((college) => college._id === e.target.value);
        setFormData({
          ...formData,
          collegeId: selected?._id || '',
          college: selected?.name || '',
          groupId: '',
          inviteCode: '',
        });
      }}
      required
      disabled={publicColleges.length === 0}
    >
      <option value="">{publicColleges.length ? 'Select registered college' : 'No colleges available for registration'}</option>
      {publicColleges.map((college) => (
        <option key={college._id} value={college._id}>{college.name}</option>
      ))}
    </select>
    {error && <div className="invalid-feedback d-block">{error}</div>}
    <div className="form-text">Select a registered institution. Your dashboard, exams, groups and results will use this workspace.</div>
  </div>
);

const uniqueValues = (groups, field) => [...new Set(groups.map((group) => group[field]).filter(Boolean))].sort();
const getGroupBranch = (group) => group.category || group.department || '';

const stepLabels = ['Account', 'Academics', 'Review'];
const stepDescriptions = [
  'Create your account and sign-in details.',
  'Connect your institution and academic group.',
  'Review the details before creating your account.',
];

const StepIndicator = ({ step }) => (
  <div className="eq-registration-progress">
    <ol className="eq-registration-steps" aria-label="Registration progress">
      {stepLabels.map((label, index) => (
        <li key={label} className={step === index + 1 ? 'is-active' : step > index + 1 ? 'is-complete' : ''} aria-current={step === index + 1 ? 'step' : undefined}>
          <span>{step > index + 1 ? <CheckCircle2 size={16} /> : String(index + 1).padStart(2, '0')}</span>
          <strong>{label}</strong>
        </li>
      ))}
    </ol>
    <div className="eq-registration-progress-copy">
      <span>STEP {String(step).padStart(2, '0')} / 03</span>
      <strong>{stepDescriptions[step - 1]}</strong>
    </div>
    <div className="eq-registration-progress-track" role="progressbar" aria-label="Registration progress" aria-valuenow={Math.round((step / stepLabels.length) * 100)} aria-valuemin="0" aria-valuemax="100">
      <span style={{ width: `${(step / stepLabels.length) * 100}%` }} />
    </div>
  </div>
);

const Register = () => {
  const { register } = useContext(AuthContext);
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [availableGroups, setAvailableGroups] = useState([]);
  const [publicColleges, setPublicColleges] = useState([]);
  const [publicCollegesLoading, setPublicCollegesLoading] = useState(true);
  const [publicCollegesError, setPublicCollegesError] = useState('');
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    collegeId: '',
    college: '',
    groupId: '',
    course: '',
    branch: '',
    semester: '',
    rollNumber: '',
    inviteCode: '',
    customFields: {},
  });

  useEffect(() => {
    fetchPublicGroups(formData.college, formData.collegeId);
  }, [formData.college, formData.collegeId]);

  const fetchPublicColleges = useCallback(async () => {
    setPublicCollegesLoading(true);
    setPublicCollegesError('');
    try {
      const res = await API.get('/colleges/public');
      setPublicColleges(res.data?.colleges || []);
    } catch (err) {
      setPublicColleges([]);
      setPublicCollegesError(getApiErrorMessage(err));
    } finally {
      setPublicCollegesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPublicColleges();
  }, [fetchPublicColleges]);

  const fetchPublicGroups = async (collegeName, collegeId) => {
    try {
      setGroupsLoading(true);
      const url = collegeId
        ? `/groups/public?collegeId=${encodeURIComponent(collegeId)}`
        : collegeName
          ? `/groups/public?college=${encodeURIComponent(collegeName)}`
          : '/groups/public';
      const res = await API.get(url);
      setAvailableGroups(res.data.groups || []);
    } catch (e) {
      console.error('Error fetching public groups:', e);
      setAvailableGroups([]);
    } finally {
      setGroupsLoading(false);
    }
  };

  const handleNextStep1 = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!formData.name.trim()) nextErrors.name = 'Full name is required';
    if (!formData.email.trim()) nextErrors.email = 'Valid email is required';
    if (!formData.password || formData.password.length < 6) nextErrors.password = 'Password must be at least 6 characters';
    if (formData.password !== formData.confirmPassword) nextErrors.confirmPassword = 'Passwords do not match';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setStep(2);
  };

  const handleAcademicChange = (field, value) => {
    const nextFormData = { ...formData, [field]: value, groupId: '' };
    if (field === 'course') {
      nextFormData.branch = '';
      nextFormData.semester = '';
    }
    if (field === 'branch') nextFormData.semester = '';
    setFormData(nextFormData);
  };

  const handleGroupSelect = (groupId) => {
    const selected = availableGroups.find((group) => group._id === groupId);
    if (selected) {
      setFormData({
        ...formData,
        groupId,
        course: selected.course || formData.course,
        branch: getGroupBranch(selected) || formData.branch,
        semester: selected.semester || formData.semester,
      });
    } else {
      setFormData({ ...formData, groupId });
    }
  };

  const handleNextStep2 = (e) => {
    e.preventDefault();

    if (!formData.college.trim()) {
      setErrors({ college: 'College or institution is required' });
      toast.warning('Please enter or select your college');
      return;
    }

    const selectedCollege = publicColleges.find((college) => college._id === formData.collegeId);
    if (selectedCollege?.settings?.requireInviteCode && !formData.inviteCode.trim()) {
      setErrors({ inviteCode: 'Invite code is required for this college' });
      toast.warning('Enter the invite code provided by your institution');
      return;
    }

    setErrors({});
    setStep(3);
  };

  const handleSubmitFinal = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const user = await register(formData);
      if (user?.pendingVerification) {
        const params = new URLSearchParams({
          email: formData.email,
          verifyEmail: String(user.emailVerificationRequired),
          verifyPhone: String(user.phoneVerificationRequired),
        });
        navigate(`/verify-registration?${params.toString()}`);
      } else if (user?.role === 'admin') navigate('/admin/dashboard');
      else if (user?.role === 'faculty') navigate('/faculty/dashboard');
      else navigate('/student/dashboard');
    } catch (err) {
      // The auth context already displays the API message.
    } finally {
      setLoading(false);
    }
  };

  const handleDynamicChange = (fieldId, value) => {
    setFormData({
      ...formData,
      customFields: { ...formData.customFields, [fieldId]: value },
    });
  };

  const selectedGroupObj = availableGroups.find((group) => group._id === formData.groupId);
  const courseOptions = uniqueValues(availableGroups, 'course');
  const branchOptions = uniqueValues(
    availableGroups
      .filter((group) => !formData.course || group.course === formData.course)
      .map((group) => ({ branch: getGroupBranch(group) })),
    'branch'
  );
  const semesterOptions = uniqueValues(
    availableGroups.filter((group) => (
      (!formData.course || group.course === formData.course)
      && (!formData.branch || getGroupBranch(group) === formData.branch)
    )),
    'semester'
  );
  const mappedGroups = availableGroups.filter((group) => (
    (!formData.course || group.course === formData.course)
    && (!formData.branch || getGroupBranch(group) === formData.branch)
    && (!formData.semester || group.semester === formData.semester)
  ));

  if (publicCollegesLoading) {
    return (
      <AuthLayout mode="register" title="Checking registration." description="Please wait while we check whether student registration is available." maxWidth={560} eyebrow="Get started with ExamiQ">
        <div className="text-center py-4" role="status">
          <span className="spinner-border spinner-border-sm text-primary me-2" />
          Checking registration availability...
        </div>
      </AuthLayout>
    );
  }

  if (publicCollegesError) {
    return (
      <AuthLayout mode="register" title="Registration unavailable." description="We could not check registration availability right now." maxWidth={560} eyebrow="Get started with ExamiQ">
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <AlertCircle size={18} />
          <span>{publicCollegesError}</span>
        </div>
        <Button type="button" variant="outline-secondary" className="w-100" onClick={fetchPublicColleges}>
          Try again
        </Button>
      </AuthLayout>
    );
  }

  if (publicColleges.length === 0) {
    return (
      <AuthLayout mode="register" title="Registration is closed." description="Student registration is currently disabled by your institution administrator." maxWidth={560} eyebrow="Get started with ExamiQ">
        <div className="alert alert-info" role="status">
          No institutions are currently accepting student registrations. Please contact your administrator for access.
        </div>
        <p className="text-center mt-4 mb-0 small text-secondary">
          Already have an account? <Link to="/login" className="text-primary text-decoration-none fw-semibold">Sign in</Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      mode="register"
      title="Start your next chapter."
      description="Your learning workspace starts here. Let's get you connected to your institution."
      maxWidth={560}
      eyebrow="GET STARTED WITH EXAMIQ"
      storyKicker="YOUR FUTURE, IN PROGRESS"
      storyTitle={<>Make today<br />count. <span>Grow from here.</span></>}
      storyDescription="Create your learning account and connect to your institution, courses, and assessment community."
    >
          <StepIndicator step={step} />

          {step === 1 && (
            <form onSubmit={handleNextStep1} className="auth-form-stack">
              <Input
                label="Full Name"
                icon={UserRound}
                autoComplete="name"
                required
                placeholder="Your full name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                error={errors.name}
                autoFocus
              />
              <Input
                label="Email Address"
                icon={Mail}
                autoComplete="email"
                type="email"
                required
                placeholder="name@institute.edu"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                error={errors.email}
              />
              <Input
                label="Mobile Number"
                icon={Phone}
                autoComplete="tel"
                type="tel"
                required
                placeholder="e.g. +919876543210"
                pattern="\+[1-9][0-9]{7,14}"
                title="Enter your number with country code, e.g. +919876543210"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
              <p className="form-text mt-n2">Include country code so we can send your SMS OTP.</p>
              <div className="row g-2">
                <div className="col-12 col-sm-6">
                  <Input
                    label="Password"
                    icon={Lock}
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder="Minimum 6 characters"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    error={errors.password}
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <Input
                    label="Confirm Password"
                    icon={Lock}
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder="Re-enter password"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    error={errors.confirmPassword}
                  />
                </div>
              </div>
              <Button type="submit" variant="primary" className="w-100 mt-2 fw-semibold">
                Continue <ArrowRight size={16} />
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleNextStep2} className="auth-form-stack">
              <div className="auth-step-card">
                <CollegeField
                  formData={formData}
                  setFormData={setFormData}
                  publicColleges={publicColleges}
                  error={errors.college}
                />

                {publicColleges.find((college) => college._id === formData.collegeId)?.settings?.requireInviteCode && (
                  <Input
                    label="College invite code"
                    placeholder="Enter invite code"
                    value={formData.inviteCode}
                    error={errors.inviteCode}
                    required
                    onChange={(e) => {
                      setFormData({ ...formData, inviteCode: e.target.value.toUpperCase().replace(/\s/g, '') });
                      setErrors((previous) => ({ ...previous, inviteCode: '' }));
                    }}
                  />
                )}

                <div className="mb-3">
                  <label htmlFor="registration-group" className="form-label d-flex justify-content-between align-items-center">
                    <span>Assigned Group / Batch (Optional)</span>
                    {groupsLoading && <span className="spinner-border spinner-border-sm text-primary" role="status" />}
                  </label>

                  {groupsLoading ? (
                    <div className="form-control bg-body-tertiary text-muted small">Loading available groups...</div>
                  ) : availableGroups.length === 0 ? (
                    <div className="alert alert-warning p-2 small mb-0 d-flex align-items-center gap-2 rounded-3">
                      <AlertCircle size={16} className="text-warning flex-shrink-0" />
                      <span>No active groups available for <strong>{formData.college || 'the selected institution'}</strong></span>
                    </div>
                  ) : (
                    <select
                      id="registration-group"
                      className="form-select fw-semibold"
                      value={formData.groupId}
                      onChange={(e) => handleGroupSelect(e.target.value)}
                    >
                      <option value="">Continue without a group</option>
                      {mappedGroups.map((group) => (
                        <option key={group._id} value={group._id}>
                          {group.name} [{group.code}] ({group.course} - Sem {group.semester})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {selectedGroupObj && (
                  <div className="eq-registration-group-summary" aria-live="polite">
                    <div className="eq-registration-group-summary-heading">
                      <strong>Selected group details</strong>
                      <span>Read only</span>
                    </div>
                    <dl className="eq-registration-group-details">
                      <div><dt>Group</dt><dd>{selectedGroupObj.name || '-'}</dd></div>
                      <div><dt>Code</dt><dd>{selectedGroupObj.code || '-'}</dd></div>
                      <div><dt>College</dt><dd>{selectedGroupObj.college || formData.college || '-'}</dd></div>
                      <div><dt>Course</dt><dd>{selectedGroupObj.course || '-'}</dd></div>
                      <div><dt>Branch</dt><dd>{getGroupBranch(selectedGroupObj) || '-'}</dd></div>
                      <div><dt>Semester</dt><dd>{selectedGroupObj.semester || '-'}</dd></div>
                      <div><dt>Section</dt><dd>{selectedGroupObj.section || '-'}</dd></div>
                      <div><dt>Academic year</dt><dd>{selectedGroupObj.academicYear || '-'}</dd></div>
                    </dl>
                    {selectedGroupObj.description && (
                      <p className="eq-registration-group-description">
                        <strong>Description:</strong> {selectedGroupObj.description}
                      </p>
                    )}
                  </div>
                )}

                <div className="row g-2">
                  <div className="col-12 col-sm-6">
                    <label htmlFor="registration-course" className="form-label">Course</label>
                    <select id="registration-course" className="form-select" value={formData.course} onChange={(e) => handleAcademicChange('course', e.target.value)}>
                      <option value="">Select course</option>
                      {courseOptions.map((course) => <option key={course} value={course}>{course}</option>)}
                    </select>
                  </div>
                  <div className="col-12 col-sm-6">
                    <label htmlFor="registration-branch" className="form-label">Branch</label>
                    <select id="registration-branch" className="form-select" value={formData.branch} onChange={(e) => handleAcademicChange('branch', e.target.value)} disabled={!formData.course}>
                      <option value="">Select branch</option>
                      {branchOptions.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
                    </select>
                  </div>
                </div>

                <div className="row g-2">
                  <div className="col-12 col-sm-6">
                    <label htmlFor="registration-semester" className="form-label">Semester</label>
                    <select id="registration-semester" className="form-select" value={formData.semester} onChange={(e) => handleAcademicChange('semester', e.target.value)} disabled={!formData.branch}>
                      <option value="">Select semester</option>
                      {semesterOptions.map((semester) => <option key={semester} value={semester}>{semester}</option>)}
                    </select>
                  </div>
                  <div className="col-12 col-sm-6">
                    <Input label="Roll Number" placeholder="Roll number" value={formData.rollNumber} onChange={(e) => setFormData({ ...formData, rollNumber: e.target.value })} />
                  </div>
                </div>
              </div>

              <DynamicFormRenderer formType="student_registration" values={formData.customFields} onChange={handleDynamicChange} />

              <div className="d-flex gap-2 mt-3">
                <Button type="button" variant="outline-secondary" onClick={() => setStep(1)} className="w-50 fw-semibold">
                  <ArrowLeft size={16} /> Back
                </Button>
                <Button type="submit" variant="primary" className="w-50 fw-semibold">
                  Continue <ArrowRight size={16} />
                </Button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleSubmitFinal} className="auth-form-stack">
              <div className="auth-summary-box">
                <h6 className="fw-bold text-body mb-3">Review your information</h6>
                <div className="auth-review-grid">
                  <div className="text-secondary">Name <strong className="text-body">{formData.name}</strong></div>
                  <div className="text-secondary">Email <strong className="text-body">{formData.email}</strong></div>
                  <div className="text-secondary">Mobile <strong className="text-body">{formData.phone}</strong></div>
                  <div className="text-secondary">Role <strong className="text-primary text-uppercase">{formData.role}</strong></div>
                  {formData.role === 'student' && (
                    <>
                      <div className="text-secondary">College <strong className="text-body">{formData.college}</strong></div>
                      <div className="text-secondary">Group / Batch <strong className="text-primary">{selectedGroupObj ? `${selectedGroupObj.name} [${selectedGroupObj.code}]` : 'Not assigned'}</strong></div>
                      <div className="text-secondary">Course / Branch <strong className="text-body">{formData.course || '-'} ({formData.branch || '-'})</strong></div>
                      <div className="text-secondary">Roll No <strong className="text-body">{formData.rollNumber || 'Will be assigned by institute'}</strong></div>
                    </>
                  )}
                </div>
              </div>

              <div className="d-flex gap-2">
                <Button type="button" variant="outline-secondary" onClick={() => setStep(2)} className="w-50 fw-semibold">
                  <ArrowLeft size={16} /> Edit Info
                </Button>
                <Button type="submit" variant="success" loading={loading} className="w-50 fw-semibold">
                  <CheckCircle2 size={16} /> Create account
                </Button>
              </div>
            </form>
          )}

          <div className="text-center mt-4 pt-3 border-top small text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="text-primary text-decoration-none fw-semibold">
              Sign in
            </Link>
          </div>
    </AuthLayout>
  );
};

export default Register;