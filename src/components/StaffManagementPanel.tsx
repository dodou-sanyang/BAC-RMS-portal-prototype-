import React, { useState } from 'react';
import { StaffAccount, UserRole } from '../types';
import { hashPassword } from '../services/staffAuth';
import {
  Users,
  UserPlus,
  Shield,
  MapPin,
  KeyRound,
  Trash2,
  Edit3,
  Check,
  X,
  AlertCircle
} from 'lucide-react';

interface StaffManagementPanelProps {
  staffAccounts: StaffAccount[];
  zoneNames: string[];
  currentUser: StaffAccount;
  onSaveStaffAccounts: (updated: StaffAccount[]) => Promise<void> | void;
}

export const StaffManagementPanel: React.FC<StaffManagementPanelProps> = ({
  staffAccounts,
  zoneNames,
  currentUser,
  onSaveStaffAccounts
}) => {
  const availableZones = zoneNames.length > 0 ? zoneNames : ['Jabang', 'Brusubi', 'Kerr Serign', 'Bijilo', 'Sukuta'];

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingAccount, setEditingAccount] = useState<StaffAccount | null>(null);

  const [staffId, setStaffId] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [role, setRole] = useState<UserRole>('collector');
  const [assignedZone, setAssignedZone] = useState<string>(availableZones[0]);
  const [password, setPassword] = useState<string>('');
  const [active, setActive] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<StaffAccount | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const collectorsCount = staffAccounts.filter((a) => a.role === 'collector' && a.active).length;
  const managersCount = staffAccounts.filter((a) => a.role === 'manager' && a.active).length;

  const openCreateModal = () => {
    const nextNum = 2001 + staffAccounts.filter((a) => a.role === 'collector').length;
    setEditingAccount(null);
    setStaffId(`COL-${nextNum}`);
    setPin(String(nextNum));
    setName('');
    setRole('collector');
    setAssignedZone(availableZones[0]);
    setPassword('');
    setActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (acc: StaffAccount) => {
    setEditingAccount(acc);
    setStaffId(acc.staffId);
    setPin(acc.pin);
    setName(acc.name);
    setRole(acc.role);
    setAssignedZone(acc.role === 'manager' ? 'ALL' : acc.assignedZone || availableZones[0]);
    setPassword('');
    setActive(acc.active);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === 'manager') {
      setAssignedZone('ALL');
    } else if (assignedZone === 'ALL' || !assignedZone) {
      setAssignedZone(availableZones[0]);
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = staffId.trim();
    const cleanPin = pin.trim();
    const cleanName = name.trim();

    if (!cleanId && !cleanPin) {
      setFormError('Staff ID or PIN is required.');
      return;
    }
    if (!cleanName) {
      setFormError('Officer full name is required.');
      return;
    }
    if (!editingAccount && password.length < 4) {
      setFormError('Password must be at least 4 characters for a new officer.');
      return;
    }
    if (editingAccount && password.length > 0 && password.length < 4) {
      setFormError('New password must be at least 4 characters (or leave blank to keep existing).');
      return;
    }

    const duplicate = staffAccounts.find(
      (a) =>
        a.id !== editingAccount?.id &&
        ((cleanId && a.staffId.toLowerCase() === cleanId.toLowerCase()) ||
          (cleanPin && a.pin.toLowerCase() === cleanPin.toLowerCase()))
    );
    if (duplicate) {
      setFormError(`Staff ID or PIN already belongs to ${duplicate.name} (${duplicate.staffId}).`);
      return;
    }

    // Prevent removing the last active manager
    if (editingAccount && editingAccount.role === 'manager' && (role !== 'manager' || !active)) {
      const otherActiveManagers = staffAccounts.filter(
        (a) => a.id !== editingAccount.id && a.role === 'manager' && a.active
      );
      if (otherActiveManagers.length === 0) {
        setFormError('At least one active Manager administrator account must remain enabled.');
        return;
      }
    }

    const nextHash = password
      ? await hashPassword(password)
      : editingAccount!.passwordHash;

    const record: StaffAccount = {
      id: editingAccount ? editingAccount.id : `staff-${Date.now()}`,
      staffId: cleanId || `STAFF-${cleanPin}`,
      pin: cleanPin || cleanId,
      name: cleanName,
      role,
      assignedZone: role === 'manager' ? 'ALL' : assignedZone || availableZones[0],
      passwordHash: nextHash,
      active,
      createdAt: editingAccount ? editingAccount.createdAt : new Date().toISOString().slice(0, 10),
      lastLoginAt: editingAccount?.lastLoginAt
    };

    const nextList = editingAccount
      ? staffAccounts.map((a) => (a.id === editingAccount.id ? record : a))
      : [...staffAccounts, record];

    await onSaveStaffAccounts(nextList);
    setIsModalOpen(false);
  };

  const handleQuickAssignZone = async (acc: StaffAccount, nextZone: string) => {
    if (acc.role !== 'collector') return;
    const nextList = staffAccounts.map((a) =>
      a.id === acc.id ? { ...a, assignedZone: nextZone } : a
    );
    await onSaveStaffAccounts(nextList);
  };

  const handleToggleActive = async (acc: StaffAccount) => {
    if (acc.id === currentUser.id) return;
    if (acc.role === 'manager' && acc.active) {
      const otherActiveManagers = staffAccounts.filter(
        (a) => a.id !== acc.id && a.role === 'manager' && a.active
      );
      if (otherActiveManagers.length === 0) return;
    }
    const nextList = staffAccounts.map((a) =>
      a.id === acc.id ? { ...a, active: !a.active } : a
    );
    await onSaveStaffAccounts(nextList);
  };

  const canDeleteAccount = (acc: StaffAccount): boolean => {
    if (acc.id === currentUser.id) return false;
    if (acc.role === 'manager') {
      const otherActiveManagers = staffAccounts.filter(
        (a) => a.id !== acc.id && a.role === 'manager' && a.active
      );
      if (otherActiveManagers.length === 0) return false;
    }
    return true;
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deleteCandidate || !canDeleteAccount(deleteCandidate)) return;
    setIsDeleting(true);
    try {
      const nextList = staffAccounts.filter((a) => a.id !== deleteCandidate.id);
      await onSaveStaffAccounts(nextList);
      setDeleteCandidate(null);
      if (editingAccount?.id === deleteCandidate.id) {
        setIsModalOpen(false);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Add Action */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#374151] text-[#d4af37] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Staff Roles &amp; Zone Assignments (Administrator)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Create Manager and Collector IDs/PINs, set passwords, and assign collectors to specific collection zone jurisdictions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4 text-[#d4af37]" />
            <span>Add Staff Officer</span>
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Active Managers (Admin)</span>
            <span className="font-mono font-bold text-base text-slate-900 tabular-nums">
              {managersCount}
            </span>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Active Zone Collectors</span>
            <span className="font-mono font-bold text-base text-slate-900 tabular-nums">
              {collectorsCount}
            </span>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Available Collection Zones</span>
            <span className="font-mono font-bold text-base text-slate-900 tabular-nums">
              {availableZones.length}
            </span>
          </div>
        </div>

        {/* Staff Roster Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">
                <th className="py-3 px-4">Staff ID / PIN</th>
                <th className="py-3 px-4">Officer Name</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Assigned Zone Jurisdiction</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-150">
              {staffAccounts.map((acc) => {
                const isSelf = acc.id === currentUser.id;
                const isLastManager =
                  acc.role === 'manager' &&
                  staffAccounts.filter((a) => a.role === 'manager' && a.active).length <= 1;

                return (
                  <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <span className="font-bold text-slate-900">{acc.staffId}</span>
                      <span className="text-[11px] text-slate-500 block">PIN: {acc.pin}</span>
                    </td>

                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {acc.name}
                      {isSelf && (
                        <span className="text-[10px] font-normal text-slate-500 ml-1.5">
                          (You)
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {acc.role === 'manager' ? (
                        <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                          <Shield className="w-3.5 h-3.5 text-[#d4af37]" />
                          Manager (Admin)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                          Collector
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {acc.role === 'manager' ? (
                        <span className="text-xs font-mono font-semibold text-slate-700">
                          All Zones ({availableZones.length})
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <select
                            value={acc.assignedZone}
                            onChange={(e) => handleQuickAssignZone(acc, e.target.value)}
                            aria-label={`Assign zone for ${acc.name}`}
                            className="px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-[#374151] outline-none cursor-pointer"
                          >
                            {availableZones.map((z) => (
                              <option key={z} value={z}>
                                {z} Zone
                              </option>
                            ))}
                            {!availableZones.includes(acc.assignedZone) && acc.assignedZone && (
                              <option value={acc.assignedZone}>{acc.assignedZone} Zone</option>
                            )}
                          </select>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isSelf || (acc.role === 'manager' && isLastManager && acc.active)}
                        onClick={() => handleToggleActive(acc)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded border transition-colors ${
                          acc.active
                            ? 'bg-gray-100 text-gray-800 border-gray-300'
                            : 'bg-red-50 text-red-700 border-red-200'
                        } disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer`}
                      >
                        {acc.active ? 'Active' : 'Suspended'}
                      </button>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(acc)}
                          className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit / Reset PW</span>
                        </button>
                        {canDeleteAccount(acc) && (
                          <button
                            type="button"
                            onClick={() => setDeleteCandidate(acc)}
                            title="Permanently delete user account"
                            className="px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete User</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Backend Google Sheet Tip */}
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
          <span className="font-bold text-slate-800">Creating Users Directly in the Google Sheet (&ldquo;Staff&rdquo; tab): </span>
          You can add a new row directly in the <span className="font-mono font-semibold text-slate-800">Staff</span> sheet using columns:{' '}
          <span className="font-mono text-slate-800">ID</span> (optional),{' '}
          <span className="font-mono text-slate-800">Staff ID</span> (e.g. <span className="font-mono">COL-2003</span>),{' '}
          <span className="font-mono text-slate-800">PIN</span> (e.g. <span className="font-mono">2003</span>),{' '}
          <span className="font-mono text-slate-800">Full Name</span>,{' '}
          <span className="font-mono text-slate-800">Role</span> (<span className="font-mono">collector</span> or <span className="font-mono">manager</span>),{' '}
          <span className="font-mono text-slate-800">Assigned Zone</span> (e.g. <span className="font-mono">Brusubi</span> or <span className="font-mono">ALL</span>),{' '}
          <span className="font-mono text-slate-800">Password Hash</span> (you may type a plain password directly, e.g. <span className="font-mono">pass123</span>),{' '}
          and <span className="font-mono text-slate-800">Active</span> (<span className="font-mono">TRUE</span>). Then click Sync to load the new user.
        </div>
      </div>

      {/* Add / Edit Staff Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 bg-[#374151] text-white border-b-2 border-[#d4af37]">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#d4af37]" />
                <h3 className="font-bold text-sm">
                  {editingAccount
                    ? `Update Officer (${editingAccount.staffId})`
                    : 'Register Manager or Collector'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-gray-300 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Staff ID *</label>
                  <input
                    type="text"
                    placeholder="e.g. COL-2003"
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded font-mono font-bold focus:ring-2 focus:ring-[#374151] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Login PIN *</label>
                  <input
                    type="text"
                    placeholder="e.g. 2003"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Officer Full Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Lamin Camara"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">User Role *</label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold focus:ring-2 focus:ring-[#374151] outline-none"
                  >
                    <option value="collector">Collector (Single Zone)</option>
                    <option value="manager">Manager (Administrator)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Assigned Zone
                  </label>
                  {role === 'manager' ? (
                    <input
                      type="text"
                      readOnly
                      value="All Zones (Admin)"
                      className="w-full p-2 bg-slate-100 border border-slate-300 rounded text-slate-600 font-semibold"
                    />
                  ) : (
                    <select
                      value={assignedZone}
                      onChange={(e) => setAssignedZone(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold focus:ring-2 focus:ring-[#374151] outline-none"
                    >
                      {availableZones.map((z) => (
                        <option key={z} value={z}>
                          {z} Zone
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {editingAccount ? 'Reset Password (leave blank to keep current)' : 'Login Password *'}
                </label>
                <input
                  type="password"
                  placeholder={editingAccount ? 'Enter new password (optional)' : 'Minimum 4 characters'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Account Active (Allow Sign-In)</span>
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <div>
                  {editingAccount && canDeleteAccount(editingAccount) && (
                    <button
                      type="button"
                      onClick={() => setDeleteCandidate(editingAccount)}
                      className="px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete User</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{editingAccount ? 'Save Officer' : 'Create Officer'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete User Confirmation Modal */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-red-700 text-white">
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5" />
                <h3 className="font-bold text-sm">Permanently Delete User Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="p-1 text-red-100 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                Are you sure you want to permanently delete{' '}
                <span className="font-bold text-slate-900">{deleteCandidate.name}</span>{' '}
                (<span className="font-mono font-bold">{deleteCandidate.staffId}</span> / PIN{' '}
                <span className="font-mono">{deleteCandidate.pin}</span>)?
              </p>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This action permanently removes the user from the portal and deletes their row from the{' '}
                  <span className="font-mono font-bold">Staff</span> Google Sheet tab. They will no longer be able to sign in.
                </span>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteCandidate(null)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDeleteAccount}
                  className="px-4 py-2 font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isDeleting ? 'Deleting...' : 'Permanently Delete User'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
