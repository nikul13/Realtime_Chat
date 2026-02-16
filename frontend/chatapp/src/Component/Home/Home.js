import { useEffect, useState, useRef, useCallback } from "react";
import socket from "../../socket.js";
import "./Home.css";
import EmojiPicker from "emoji-picker-react";

const Home = () => {
  const localStreamRef = useRef(null);
  const pendingIceCandidates = useRef([]);
  const callStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const [imageMenuId, setImageMenuId] = useState(null);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [newMessagesCount, setNewMessagesCount] = useState(0);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);

  const [selectedUsernames, setSelectedUsernames] = useState([]);

  const [showCameraModal, setShowCameraModal] = useState(false);
  const [isVideoRecording, setIsVideoRecording] = useState(false);

  const callActiveRef = useRef(false);

  const [username, setUsername] = useState(null);
  const [tempName, setTempName] = useState("");

  const [activeChatId, setActiveChatId] = useState(null); // user OR group

  const joinedRef = useRef(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [callPeerId, setCallPeerId] = useState(null);

  const [groups, setGroups] = useState([]);
  const [selectedUserSocketIds, setSelectedUserSocketIds] = useState([]);

  const peerRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const [users, setUsers] = useState([]);

  const [inCall, setInCall] = useState(false);
  const [incomingCall, setIncomingCall] = useState(null);

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [mySocketId, setMySocketId] = useState("");
  const [videoRecorder, setVideoRecorder] = useState(null);

  const [previewImage, setPreviewImage] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [zoomImage, setZoomImage] = useState(null);

  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showCameraOptions, setShowCameraOptions] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const videoRef = useRef(null);
  const mediaChunksRef = useRef([]);
  const [showCreateChat, setShowCreateChat] = useState(false);

  const scrollToBottom = (force = false) => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    // If force OR user near bottom → scroll
    if (force || distanceFromBottom < 120) {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
      });
    }
  };

  const onEmojiClick = (emojiData) => {
    setMessage((prev) => prev + emojiData.emoji);
  };

  const getLastMessagePreview = (chatId, isGroup = false) => {
    const filtered = messages
      .filter((m) =>
        isGroup
          ? m.groupId === chatId
          : m.roomId === getPrivateRoomId(username, chatId),
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (!filtered.length) return "";

    const last = filtered[0];

    if (last.type === "text") return last.text.slice(0, 30);
    if (last.type === "image") return "📷 Photo";
    if (last.type === "video") return "🎥 Video";
    if (last.type === "audio") return "🎤 Voice message";
    if (last.type === "document") return "📄 Document";

    return "";
  };

  const getLastActivityTime = (chatId, isGroup = false) => {
    const filtered = messages.filter((m) =>
      isGroup
        ? m.groupId === chatId
        : m.roomId === getPrivateRoomId(username, chatId),
    );

    if (!filtered.length) return 0;

    const last = filtered.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    )[0];

    return new Date(last.createdAt).getTime();
  };

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const distanceFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;

      if (distanceFromBottom > 150) {
        setShowScrollButton(true);
      } else {
        setShowScrollButton(false);
        setNewMessagesCount(0);
      }
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    scrollToBottom(false);
  }, [messages]);

  useEffect(() => {
    window.peerRef = peerRef;
  }, []);

  const getPrivateRoomId = (userA, userB) => {
    return ["chat", userA, userB].sort().join("_");
  };

  useEffect(() => {
    const onUsers = (list) => {
      const unique = new Map();
      list.forEach((u) => unique.set(u.username, u));
      setUsers(Array.from(unique.values()));
    };

    socket.on("users", onUsers);
    return () => socket.off("users", onUsers);
  }, []);

  useEffect(() => {
    if (username && !joinedRef.current) {
      socket.emit("join", { username });
      joinedRef.current = true;
      localStorage.setItem("username", username);
    }
  }, [username]);

  useEffect(() => {
    if (username) {
      socket.emit("load-chat-list", { username });
      socket.emit("load-groups", { username });
    }
  }, [username]);

  useEffect(() => {
    if (!peerRef.current) return;

    console.log(
      peerRef.current.getReceivers().map((r) => ({
        kind: r.track?.kind,
        muted: r.track?.muted,
        state: r.track?.readyState,
      })),
    );
  }, [inCall]);

  const attachStreams = () => {
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
      remoteVideoRef.current.play().catch(() => {});
    }

    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.muted = true;
      localVideoRef.current.play().catch(() => {});
    }
  };

  useEffect(() => {
    groups.forEach((g) => {
      socket.emit("join-room", g.groupId);
    });
  }, [groups]);

  useEffect(() => {
    socket.on("groups-list", (groups) => {
      setGroups(groups);
    });

    return () => socket.off("groups-list");
  }, []);

  const downloadFile = async (url, filename = "file") => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();

      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename || "download";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(link.href);
    } catch (err) {
      alert("Download failed");
    }
  };

  /* ---------------- LISTEN MESSAGES ---------------- */
  useEffect(() => {
    const handleMessage = (msg) => {
      setMessages((prev) => [...prev, msg]);

      const container = messagesContainerRef.current;
      if (!container) return;

      const distanceFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;

      const isGroup = msg.groupId;
      const chatId = isGroup
        ? msg.groupId
        : msg.roomId?.includes(username)
          ? msg.roomId.split("_").find((u) => u !== username && u !== "chat")
          : null;

      // If message not in active chat → increase sidebar unread
      if (chatId && chatId !== activeChatId) {
        setUnreadCounts((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] || 0) + 1,
        }));
      }

      // If in active chat but user scrolled up → show arrow badge
      if (chatId === activeChatId && distanceFromBottom > 150) {
        setNewMessagesCount((prev) => prev + 1);
      }
    };

    socket.on("message", handleMessage);
    return () => socket.off("message", handleMessage);
  }, [activeChatId, username]);

  useEffect(() => {
    socket.on("connect", () => {
      setMySocketId(socket.id);
    });

    return () => socket.off("connect");
  }, []);
  useEffect(() => {
    socket.on("chat-history", (msgs) => {
      setMessages(msgs);
    });

    return () => socket.off("chat-history");
  }, []);

  const toggleCamera = () => {
    if (!localStreamRef.current) return;

    localStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = !isCameraOff;
    });

    setIsCameraOff(!isCameraOff);
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;

    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !isMuted; // 🔥 correct toggle
    });

    setIsMuted(!isMuted);
  };
  const stopCamera = useCallback(() => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraStream(null);
    setIsVideoRecording(false);
  }, [cameraStream]);

  const createPeerConnection = (targetSocketId) => {
    const peer = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    peer.ontrack = (event) => {
      if (!remoteStreamRef.current) {
        remoteStreamRef.current = new MediaStream();
      }
      remoteStreamRef.current.addTrack(event.track);
      setTimeout(attachStreams, 0);
    };

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        socket.emit("ice-candidate", {
          toSocketId: targetSocketId,
          candidate: e.candidate,
        });
      }
    };

    return peer;
  };

  const getLastMessageTime = (userSocketId) => {
    const roomId = getPrivateRoomId(username, userSocketId);

    const lastMsg = [...messages]
      .filter((m) => m.roomId === roomId) // ✅ ONLY roomId
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

    return lastMsg ? new Date(lastMsg.createdAt).getTime() : 0;
  };

  useEffect(() => {
    const handleCallEnded = () => {
      callActiveRef.current = false;

      if (peerRef.current) {
        peerRef.current.close();
        peerRef.current = null;
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }

      stopCamera();

      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (localVideoRef.current) localVideoRef.current.srcObject = null;

      setCallPeerId(null);
      setInCall(false);
      setIncomingCall(null);
    };

    socket.on("call-ended", handleCallEnded);

    return () => socket.off("call-ended", handleCallEnded);
  }, [stopCamera]);

  useEffect(() => {
    socket.on("call-rejected", () => {
      if (peerRef.current) {
        peerRef.current.close();
        peerRef.current = null;
      }

      setInCall(false);
      alert("Call rejected");
    });

    return () => socket.off("call-rejected");
  }, []);

  const startCall = async (targetSocketId) => {
    if (!targetSocketId || inCall) return;

    // ✅ JOIN PRIVATE ROOM FIRST
    const roomId = getPrivateRoomId(username, activeChatId);
    socket.emit("join-room", roomId);

    remoteStreamRef.current = new MediaStream();
    callActiveRef.current = true;
    setInCall(true);
    setCallPeerId(targetSocketId);

    const stream = await getCallStream();
    localStreamRef.current = stream;

    const peer = createPeerConnection(targetSocketId);
    peerRef.current = peer;

    stream.getTracks().forEach((track) => peer.addTrack(track, stream));

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    socket.emit("call-user", {
      toSocketId: targetSocketId,
      offer,
    });

    setTimeout(attachStreams, 0);
  };
  useEffect(() => {
    const onIncomingCall = ({ fromSocketId, fromUsername, offer }) => {
      console.log("📲 Incoming call from:", fromUsername, fromSocketId);

      setIncomingCall({
        fromSocketId,
        fromUsername, // ✅ REQUIRED
        offer,
      });

      setCallPeerId(fromSocketId);
    };

    const onCallAnswered = async ({ answer }) => {
      const peer = peerRef.current;
      if (!peer || !callActiveRef.current) return;

      if (peer.signalingState !== "have-local-offer") return;

      await peer.setRemoteDescription(answer);

      for (const c of pendingIceCandidates.current) {
        await peer.addIceCandidate(new RTCIceCandidate(c));
      }
      pendingIceCandidates.current = [];
    };

    const onIceCandidate = async ({ candidate }) => {
      const peer = peerRef.current;
      if (!peer) return;

      if (peer.remoteDescription) {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        pendingIceCandidates.current.push(candidate);
      }
    };

    socket.on("incoming-call", onIncomingCall);
    socket.on("call-answered", onCallAnswered);
    socket.on("ice-candidate", onIceCandidate);

    return () => {
      socket.off("incoming-call", onIncomingCall);
      socket.off("call-answered", onCallAnswered);
      socket.off("ice-candidate", onIceCandidate);
    };
  }, []);

  useEffect(() => {
    socket.on("username-error", (msg) => {
      alert(msg);
      setUsername("");
    });

    return () => socket.off("username-error");
  }, []);

  const acceptCall = async () => {
    if (!incomingCall) return;

    const roomId = getPrivateRoomId(username, incomingCall.fromUsername);
    socket.emit("join-room", roomId); // 🔥 REQUIRED

    remoteStreamRef.current = new MediaStream();
    callActiveRef.current = true;
    setInCall(true);

    const peer = createPeerConnection(incomingCall.fromSocketId);
    peerRef.current = peer;

    const stream = await getCallStream();
    localStreamRef.current = stream;

    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
    });

    await peer.setRemoteDescription(incomingCall.offer);

    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);

    socket.emit("answer-call", {
      toSocketId: incomingCall.fromSocketId,
      answer,
    });

    setTimeout(attachStreams, 0);
    setIncomingCall(null);
  };

  const endCall = () => {
    callActiveRef.current = false;

    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    if (callStreamRef.current) {
      callStreamRef.current.getTracks().forEach((t) => t.stop());
      callStreamRef.current = null;
    }

    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;

    socket.emit("end-call", { toSocketId: callPeerId });

    setInCall(false);
    setIncomingCall(null);
    setCallPeerId(null);
  };

  /* ---------------- SEND TEXT ---------------- */
  const sendMessage = () => {
    if (!message.trim() || !activeChatId) return;

    if (activeChatId.startsWith("group_")) {
      socket.emit("group-message", {
        groupId: activeChatId,
        text: message,
        name: username,
      });
    } else {
      const roomId = getPrivateRoomId(username, activeChatId);

      socket.emit("private-message", {
        roomId,
        text: message,
        name: username,
      });
    }

    setMessage("");
  };

  const createGroup = () => {
    if (selectedUsernames.length < 2) {
      alert("Select at least 2 users");
      return;
    }

    const groupName = prompt("Group name");
    if (!groupName) return;

    socket.emit("create-group", {
      name: groupName,
      members: selectedUsernames,
      createdBy: username,
    });

    setSelectedUsernames([]);
    setShowCreateChat(false);
  };

  useEffect(() => {
    socket.on("group-created", (group) => {
      setGroups((prev) => [...prev, group]);
    });

    return () => socket.off("group-created");
  }, []);

  /* ---------------- FILE SELECT ---------------- */
  const sendMedia = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    const isAudio = file.type.startsWith("audio/");
    const isDocument = !isImage && !isVideo && !isAudio;

    setImageFile(file);

    if (isImage || isVideo || isAudio) {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        setPreviewImage({
          type: isImage ? "image" : isVideo ? "video" : "audio",
          url: reader.result,
          name: file.name,
        });
      };
    } else {
      setPreviewImage({
        type: "document",
        name: file.name,
        size: file.size,
      });
    }

    e.target.value = "";
  };

  const sendPreviewFile = async () => {
    const formData = new FormData();
    formData.append("file", imageFile);
    formData.append("type", previewImage.type);
    formData.append("name", username);
    formData.append("socketId", socket.id);

    if (activeChatId.startsWith("group_")) {
      formData.append("groupId", activeChatId);
    } else {
      formData.append("roomId", getPrivateRoomId(username, activeChatId));
    }

    await fetch("http://localhost:9000/api/upload", {
      method: "POST",
      body: formData,
    });

    setPreviewImage(null);
    setImageFile(null);
  };

  const downloadImage = async (url, filename = "image") => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();

      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();

      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch (err) {
      alert("Image download failed");
    }
  };

  const openUserChat = (targetUsername) => {
    const roomId = getPrivateRoomId(username, targetUsername);

    setActiveChatId(targetUsername);
    socket.emit("join-room", roomId);
    socket.emit("load-messages", roomId);

    setUnreadCounts((prev) => ({
      ...prev,
      [targetUsername]: 0,
    }));

    setNewMessagesCount(0);

    setTimeout(() => scrollToBottom(true), 100);
  };

  /* ---------------- AUDIO RECORD ---------------- */
  const stopRecording = () => {
    if (!mediaRecorder) return;

    mediaRecorder.stop();
    setMediaRecorder(null);
    setIsRecording(false); // ✅ IMPORTANT
  };

  const startRecording = async () => {
    if (isRecording) return;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    const recorder = new MediaRecorder(stream);
    mediaChunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) mediaChunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(mediaChunksRef.current, { type: "audio/webm" });
      const file = new File([blob], `audio-${Date.now()}.webm`, {
        type: "audio/webm",
      });

      setImageFile(file);
      setPreviewImage({
        type: "audio",
        url: URL.createObjectURL(file),
        name: file.name,
      });

      stream.getTracks().forEach((t) => t.stop());
    };

    recorder.start();
    setMediaRecorder(recorder);
    setIsRecording(true); // ✅ IMPORTANT
  };

  const getChatTarget = () => {
    if (!activeChatId) return {};

    const isGroup = activeChatId.startsWith("group_");

    return {
      isGroup,
      roomId: isGroup ? null : getPrivateRoomId(username, activeChatId),
      groupId: isGroup ? activeChatId : null,
    };
  };

  const getDocIcon = (fileName) => {
    const ext = fileName.split(".").pop().toLowerCase();

    switch (ext) {
      case "pdf":
        return { label: "PDF", color: "#e74c3c" }; // red

      case "doc":
      case "docx":
        return { label: "DOC", color: "#2b579a" }; // word blue

      case "xls":
      case "xlsx":
        return { label: "XLS", color: "#217346" }; // excel green

      case "ppt":
      case "pptx":
        return { label: "PPT", color: "#d24726" }; // ppt orange

      case "zip":
      case "rar":
        return { label: "ZIP", color: "#6c757d" }; // gray

      case "txt":
        return { label: "TXT", color: "#6f42c1" }; // purple

      default:
        return { label: "FILE", color: "#495057" }; // default
    }
  };

  const openCamera = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true, // ✅ remove mic to stop echo
    });

    setCameraStream(stream);
  };

  const startVideoRecording = () => {
    if (!cameraStream) return;

    const options = { mimeType: "video/webm;codecs=vp9,opus" };

    const recorder = new MediaRecorder(cameraStream, options);
    mediaChunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        mediaChunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(mediaChunksRef.current, {
        type: "video/webm",
      });

      const file = new File([blob], "video.webm", {
        type: "video/webm",
      });

      setImageFile(file);
      setPreviewImage({
        type: "video",
        url: URL.createObjectURL(file),
      });

      stopCamera();
      setShowCameraModal(false);
      setVideoRecorder(null);
    };

    recorder.start();
    setVideoRecorder(recorder);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !cameraStream) return;

    const canvas = document.createElement("canvas");
    const video = videoRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    canvas.getContext("2d").drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      const file = new File([blob], "photo.png", {
        type: "image/png",
      });

      setImageFile(file);
      setPreviewImage({
        type: "image",
        url: URL.createObjectURL(file),
      });

      // ✅ CLOSE CAMERA PROPERLY
      stopCamera();
      setShowCameraModal(false);
    });
  };

  useEffect(() => {
    if (showCameraModal && cameraStream && videoRef.current) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [showCameraModal, cameraStream]);

  async function getCallStream() {
    if (callStreamRef.current && callStreamRef.current.active) {
      return callStreamRef.current;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });

    callStreamRef.current = stream;
    return stream;
  }

  if (!username) {
    return (
      <div
        className="vh-100 d-flex justify-content-center align-items-center"
        style={{ background: "linear-gradient(135deg, #667eea, #764ba2)" }}
      >
        <div
          className="bg-white p-4 rounded-4 shadow"
          style={{ width: "350px" }}
        >
          <h4 className="text-center mb-3">Enter Username</h4>

          <input
            className="form-control rounded-pill mb-3"
            placeholder="Your name..."
            value={tempName}
            onChange={(e) => setTempName(e.target.value)}
            onKeyDown={(e) =>
              e.key === "Enter" &&
              tempName.trim() &&
              setUsername(tempName.trim())
            }
          />

          <button
            className="btn btn-primary w-100 rounded-pill"
            onClick={() => {
              if (!tempName.trim()) return alert("Enter username");
              setUsername(tempName.trim());
            }}
          >
            Join Chat
          </button>
        </div>
      </div>
    );
  }

  const sortedChats = [
    ...groups.map((g) => ({
      type: "group",
      id: g.groupId,
      name: g.name,
    })),
    ...users
      .filter((u) => u.username !== username)
      .map((u) => ({
        type: "user",
        id: u.username,
        name: u.username,
        online: u.online,
      })),
  ].sort((a, b) => {
    const timeA = getLastActivityTime(a.id, a.type === "group");
    const timeB = getLastActivityTime(b.id, b.type === "group");
    return timeB - timeA;
  });

  return (
    <div className="app-root">
      <div className="chat-app">
        {/* ================= SIDEBAR ================= */}
        <div className="chat-sidebar">
          {/* ===== HEADER ===== */}
          <div className="sidebar-header d-flex justify-content-between align-items-center px-3">
            <div className="d-flex align-items-center gap-2">
              <img
                src="symbol.jpg" // <-- icon from public folder
                className="sidebar-logo"
              />
              <span className="sidebar-title">NexTalk</span>
            </div>

            <button
              className="btn btn-sm btn-light"
              title="New chat / New group"
              onClick={() => setShowCreateChat(true)}
            >
              ➕
            </button>
          </div>

          {/* ===== CHAT LIST ===== */}
          <div className="sidebar-users">
            {/* ================= GROUPS ================= */}
            {groups.map((g) => (
              <div
                key={g.groupId}
                className={`sidebar-user ${
                  activeChatId === g.groupId ? "active" : ""
                }`}
                onClick={() => {
                  setActiveChatId(g.groupId);
                  socket.emit("join-room", g.groupId);
                  socket.emit("load-messages", g.groupId);

                  setTimeout(() => scrollToBottom(true), 100);
                }}
              >
                <div className="avatar">👥</div>

                <div className="user-info">
                  <div className="user-name d-flex justify-content-between align-items-center">
                    <span>{g.name}</span>

                    {unreadCounts[g.groupId] > 0 && (
                      <span className="unread-badge">
                        {unreadCounts[g.groupId]}
                      </span>
                    )}
                  </div>
                  <div className="user-status preview">
                    {getLastMessagePreview(g.groupId, true)}
                  </div>
                </div>
              </div>
            ))}

            {/* ================= USERS ================= */}
            {users
              .filter(
                (u) =>
                  u.username !== username && // 🔥 hide self
                  u.socketId !== mySocketId,
              )
              .sort((a, b) => {
                const timeA = getLastMessageTime(a.username);
                const timeB = getLastMessageTime(b.username);

                // 🔥 latest chat first
                return timeB - timeA;
              })
              .map((u) => (
                <div
                  key={u.socketId}
                  className={`sidebar-user ${
                    activeChatId === u.username ? "active" : ""
                  }`}
                  onClick={() => {
                    openUserChat(u.username);
                  }}
                >
                  <div className="avatar-wrapper">
                    <div className="avatar">
                      {u.username.slice(0, 2).toUpperCase()}
                    </div>

                    {u.online && <span className="online-dot"></span>}
                  </div>

                  <div className="user-info">
                    <div className="user-name d-flex justify-content-between align-items-center">
                      <span>{u.username}</span>

                      {unreadCounts[u.username] > 0 && (
                        <span className="unread-badge">
                          {unreadCounts[u.username]}
                        </span>
                      )}
                    </div>
                    <div className="user-status preview">
                      {getLastMessagePreview(u.username)}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* ================= CHAT COLUMN ================= */}
        <div className="flex-grow-1 d-flex flex-column">
          {/* ================= HEADER ================= */}
          <div className="bg-primary text-white fw-bold chat-header d-flex align-items-center">
            <div className="flex-grow-1 text-center">
              Realtime Chat & Video Call – {username}
            </div>

            {/* 📹 PRIVATE VIDEO CALL BUTTON */}
            {activeChatId && !activeChatId.startsWith("group_") && !inCall && (
              <button
                className="btn btn-light btn-sm ms-2"
                title="Start Video Call"
                onClick={() => {
                  const targetUser = users.find(
                    (u) => u.username === activeChatId,
                  );

                  if (
                    !targetUser ||
                    !targetUser.online ||
                    !targetUser.socketId
                  ) {
                    alert("User is offline");
                    return;
                  }

                  startCall(targetUser.socketId);
                }}
              >
                📹
              </button>
            )}
          </div>

          {/* ================= MESSAGES ================= */}
          <div className="chat-messages" ref={messagesContainerRef}>
            {messages
              .filter((msg) => {
                if (!activeChatId) return false;

                // GROUP CHAT
                if (activeChatId.startsWith("group_")) {
                  return msg.groupId === activeChatId;
                }

                // PRIVATE CHAT (ONLY roomId)
                const roomId = getPrivateRoomId(username, activeChatId);
                return msg.roomId === roomId;
              })
              .map((msg) => {
                const isSender = msg.name === username;

                return (
                  <div
                    key={msg._id || `${msg.createdAt}-${msg.socketId}`}
                    className={`chat-bubble ${isSender ? "sent" : "received"}`}
                  >
                    <div className="bubble-inner">
                      {/* NAME */}
                      <div className="fw-bold small mb-1">
                        {isSender ? "You" : msg.name}
                      </div>

                      {/* TEXT */}
                      {msg.type === "text" && <div>{msg.text}</div>}

                      {msg.type === "image" && (
                        <div className="wa-media-box">
                          <img
                            src={msg.imageUrl}
                            alt="img"
                            onClick={() => setZoomImage(msg.imageUrl)}
                          />

                          {/* THREE DOT BUTTON */}
                          <button
                            className="image-menu-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setImageMenuId(
                                imageMenuId === msg._id ? null : msg._id,
                              );
                            }}
                          >
                            ⋮
                          </button>

                          {/* MENU */}
                          {imageMenuId === msg._id && (
                            <div className="image-menu">
                              <button
                                onClick={() => {
                                  downloadImage(
                                    msg.imageUrl,
                                    msg.fileName || "image.png",
                                  );
                                  setImageMenuId(null);
                                }}
                                className="image-menu-item"
                              >
                                ⬇ Download
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {msg.type === "audio" && (
                        <div className="wa-voice">
                          <audio
                            src={msg.audioUrl}
                            controls
                            preload="metadata"
                          />
                        </div>
                      )}

                      {/* AUDIO (recorded OR uploaded music)
                      {(msg.type === "audio" ||
                        (msg.fileUrl &&
                          msg.fileName?.match(/\.(mp3|wav|ogg|webm)$/i))) && (
                        <div className="wa-voice">
                          <audio
                            src={msg.audioUrl || msg.fileUrl}
                            controls
                            preload="metadata"
                          />
                        </div>
                      )} */}

                      {msg.type === "video" && (
                        <div className="video-wrapper">
                          <video
                            src={msg.fileUrl}
                            controls
                            controlsList="nodownload noplaybackrate"
                            onContextMenu={(e) => e.preventDefault()}
                            className="wa-media-box"
                          />
                          <button
                            className="media-download"
                            onClick={() =>
                              downloadFile(msg.fileUrl, msg.fileName)
                            }
                          >
                            ⬇
                          </button>
                        </div>
                      )}

                      {msg.type === "document" && (
                        <div className="doc-card">
                          <div className="doc-left">
                            <div
                              className="doc-icon"
                              style={{
                                background: getDocIcon(msg.fileName).color,
                              }}
                            >
                              {getDocIcon(msg.fileName).label}
                            </div>
                          </div>

                          <div className="doc-info">
                            <div className="doc-name">{msg.fileName}</div>
                            <div className="doc-size">
                              {(msg.fileSize / (1024 * 1024)).toFixed(2)} MB
                            </div>

                            <div className="doc-actions">
                              <a
                                href={msg.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="doc-btn"
                              >
                                Open
                              </a>

                              <button
                                className="doc-btn outline"
                                onClick={async () => {
                                  try {
                                    const response = await fetch(msg.fileUrl);
                                    const blob = await response.blob();

                                    const url =
                                      window.URL.createObjectURL(blob);
                                    const link = document.createElement("a");

                                    link.href = url;
                                    link.download =
                                      msg.fileName || "document.pdf";

                                    document.body.appendChild(link);
                                    link.click();
                                    document.body.removeChild(link);

                                    window.URL.revokeObjectURL(url);
                                  } catch (err) {
                                    alert("Download failed");
                                  }
                                }}
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            <div ref={messagesEndRef} />
          </div>
          {showScrollButton && (
            <div className="scroll-wrapper">
              {newMessagesCount > 0 && (
                <div className="new-msg-badge">{newMessagesCount} New</div>
              )}

              <button
                className="scroll-to-bottom-btn"
                onClick={() => {
                  scrollToBottom(true);
                  setNewMessagesCount(0);
                }}
              >
                ⬇
              </button>
            </div>
          )}

          {showCreateChat && (
            <div className="modal-backdrop">
              <div className="modal-box">
                <h6>Select users</h6>

                {users
                  .filter((u) => u.username !== username)
                  .map((u) => (
                    <label key={u.socketId}>
                      <input
                        type="checkbox"
                        checked={selectedUsernames.includes(u.username)}
                        onChange={(e) => {
                          setSelectedUsernames((prev) =>
                            e.target.checked
                              ? [...prev, u.username]
                              : prev.filter((name) => name !== u.username),
                          );
                        }}
                      />

                      {u.username}
                    </label>
                  ))}

                <button onClick={createGroup}>Create Group</button>
                <button onClick={() => setShowCreateChat(false)}>Cancel</button>
              </div>
            </div>
          )}

          {showEmojiPicker && (
            <div className="emoji-picker-wrapper">
              {/* HEADER */}
              <div className="emoji-header">
                <span>Emojis</span>
                <button
                  className="emoji-close-btn"
                  onClick={() => setShowEmojiPicker(false)}
                >
                  ❌
                </button>
              </div>

              {/* EMOJI PICKER */}
              <EmojiPicker onEmojiClick={onEmojiClick} />
            </div>
          )}

          <div className="wa-input-bar">
            <button
              className="btn btn-outline-dark rounded-circle"
              onClick={() => setShowAttachMenu(!showAttachMenu)}
            >
              📎
            </button>

            {showAttachMenu && (
              <div className="wa-attach-menu">
                <div
                  className="attach-item"
                  onClick={() => {
                    document.getElementById("photoUpload").click();
                    setShowAttachMenu(false);
                  }}
                >
                  🖼️ Photos
                </div>

                <div
                  className="attach-item"
                  onClick={() => {
                    document.getElementById("videoUpload").click();
                    setShowAttachMenu(false);
                  }}
                >
                  🎥 Video
                </div>

                <div
                  className="attach-item"
                  onClick={() => {
                    document.getElementById("docUpload").click();
                    setShowAttachMenu(false);
                  }}
                >
                  📄 Document
                </div>

                <div
                  className="attach-item"
                  onClick={() => {
                    setShowCameraModal(true);
                    openCamera();
                    setShowAttachMenu(false);
                  }}
                >
                  📷 Camera
                </div>

                <div
                  className="attach-item"
                  onClick={() => {
                    document.getElementById("audioUpload").click();
                    setShowAttachMenu(false);
                  }}
                >
                  🎵 Audio
                </div>
              </div>
            )}

            <button
              className={`btn ${
                isRecording ? "btn-danger" : "btn-outline-dark"
              } rounded-circle`}
              onClick={isRecording ? stopRecording : startRecording}
            >
              {isRecording ? "⏹️" : "🎤"}
            </button>

            <button
              className="btn btn-outline-dark rounded-circle"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            >
              😊
            </button>

            <input
              className="form-control rounded-pill"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Type a message..."
            />

            <button
              className="btn btn-success rounded-pill px-4"
              onClick={sendMessage}
            >
              Send
            </button>
          </div>

          {showCameraModal && (
            <div className="camera-overlay">
              <div className="camera-box">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="camera-video"
                />

                <div className="camera-actions">
                  <button onClick={capturePhoto}>📸</button>

                  {!isVideoRecording ? (
                    <button
                      onClick={() => {
                        startVideoRecording();
                        setIsVideoRecording(true);
                      }}
                    >
                      🎥
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (
                          videoRecorder &&
                          videoRecorder.state !== "inactive"
                        ) {
                          videoRecorder.stop();
                        }
                        setIsVideoRecording(false);
                      }}
                    >
                      ⏹
                    </button>
                  )}

                  <button
                    className="close"
                    onClick={() => {
                      stopCamera();
                      setShowCameraModal(false);
                    }}
                  >
                    ❌
                  </button>
                </div>
              </div>
            </div>
          )}

          {previewImage && (
            <div className="preview-box">
              {/* IMAGE */}
              {previewImage.type === "image" && (
                <img src={previewImage.url} style={{ maxWidth: "200px" }} />
              )}

              {/* VIDEO */}
              {previewImage.type === "video" && (
                <video
                  controls
                  src={previewImage.url}
                  style={{ maxWidth: "240px" }}
                />
              )}

              {/* AUDIO */}
              {previewImage.type === "audio" && (
                <audio controls src={previewImage.url} />
              )}

              {/* DOCUMENT */}
              {previewImage.type === "document" && (
                <div>📄 {previewImage.name}</div>
              )}

              <div className="preview-actions">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setPreviewImage(null);
                    setImageFile(null);
                  }}
                >
                  ❌ Cancel
                </button>

                <button className="btn btn-primary" onClick={sendPreviewFile}>
                  ✅ Send
                </button>
              </div>
            </div>
          )}

          {/* ===== HIDDEN FILE INPUTS ===== */}
          <input
            id="photoUpload"
            type="file"
            hidden
            accept="image/*"
            onChange={sendMedia}
          />

          <input
            id="videoUpload"
            type="file"
            hidden
            accept="video/*"
            onChange={sendMedia}
          />

          <input
            id="audioUpload"
            type="file"
            hidden
            accept="audio/*"
            onChange={sendMedia}
          />

          <input
            id="docUpload"
            type="file"
            hidden
            accept=".pdf,.doc,.docx,.zip,.rar,.txt,.ppt,.pptx,.xls,.xlsx"
            onChange={sendMedia}
          />

          {zoomImage && (
            <div className="media-overlay" onClick={() => setZoomImage(null)}>
              <img src={zoomImage} alt="zoom" />
              <a href={zoomImage} download className="download-btn">
                ⬇
              </a>
            </div>
          )}

          {inCall && (
            <div className="wa-call-overlay">
              {/* REMOTE VIDEO (FULL SCREEN) */}
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="wa-remote-video"
              />

              {/* LOCAL VIDEO (SMALL BOX) */}
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="wa-local-video"
              />

              {/* CALL CONTROLS */}
              <div className="wa-call-controls">
                <button onClick={toggleMute} title="Mute / Unmute">
                  {isMuted ? "🎤" : "🔇"}
                </button>

                <button onClick={toggleCamera} title="Camera On / Off">
                  {isCameraOff ? "📷" : "🚫"}
                </button>

                <button className="end" onClick={endCall} title="End Call">
                  ❌
                </button>
              </div>
            </div>
          )}

          {incomingCall && (
            <div className="incoming-call">
              <p>📞 {incomingCall.fromUsername} is calling...</p>

              <div className="call-buttons">
                <button
                  className="reject"
                  onClick={() => {
                    socket.emit("end-call", {
                      toSocketId: incomingCall.fromSocketId,
                    });
                    setIncomingCall(null);
                    setCallPeerId(null);
                    setInCall(false);
                  }}
                >
                  ❌
                </button>

                <button className="accept" onClick={acceptCall}>
                  📹
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
