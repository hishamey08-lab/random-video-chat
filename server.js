const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

let waitingUser = null;

app.get("/", (req, res) => {
    res.send(`
<!DOCTYPE html>
<html>
<head>
    <title>Random Video Chat</title>
    <style>
        body { background: black; text-align: center; color: white; font-family: Arial; }
        video { width: 45%; border-radius: 10px; margin: 10px; background: #222; }
        button { padding: 10px 20px; font-size: 18px; margin-top: 20px; }
    </style>
</head>
<body>

<h2>Random Video Chat</h2>
<p id="status">Connecting...</p>

<video id="myVideo" autoplay muted playsinline></video>
<video id="partnerVideo" autoplay playsinline></video>

<br>
<button onclick="nextUser()">Next</button>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
let localStream;
let peer;
const status = document.getElementById("status");

navigator.mediaDevices.getUserMedia({ video: true, audio: true })
.then(stream => {
    localStream = stream;
    document.getElementById("myVideo").srcObject = stream;
})
.catch(() => alert("Camera access denied"));

socket.on("waiting", () => {
    status.innerText = "Waiting for partner...";
});

socket.on("matched", async () => {
    status.innerText = "Partner found!";
    startPeer(true);
});

socket.on("offer", async (offer) => {
    startPeer(false);
    await peer.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    socket.emit("answer", answer);
});

socket.on("answer", async (answer) => {
    await peer.setRemoteDescription(new RTCSessionDescription(answer));
});

socket.on("ice-candidate", async (candidate) => {
    try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {}
});

socket.on("partner-disconnected", () => {
    status.innerText = "Partner disconnected";
    if (peer) peer.close();
});

function startPeer(isCaller) {

    peer = new RTCPeerConnection({
        iceServers: [
            { urls: "stun:stun.l.google.com:19302" }
        ]
    });

    localStream.getTracks().forEach(track => {
        peer.addTrack(track, localStream);
    });

    peer.ontrack = (event) => {
        document.getElementById("partnerVideo").srcObject = event.streams[0];
    };

    peer.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit("ice-candidate", event.candidate);
        }
    };

    if (isCaller) {
        peer.createOffer().then(offer => {
            peer.setLocalDescription(offer);
            socket.emit("offer", offer);
        });
    }
}

function nextUser() {
    location.reload();
}
</script>

</body>
</html>
    `);
});

io.on("connection", (socket) => {

    if (waitingUser) {
        socket.partner = waitingUser;
        waitingUser.partner = socket;

        socket.emit("matched");
        waitingUser.emit("matched");

        waitingUser = null;
    } else {
        waitingUser = socket;
        socket.emit("waiting");
    }

    socket.on("offer", data => {
        if (socket.partner) socket.partner.emit("offer", data);
    });

    socket.on("answer", data => {
        if (socket.partner) socket.partner.emit("answer", data);
    });

    socket.on("ice-candidate", data => {
        if (socket.partner) socket.partner.emit("ice-candidate", data);
    });

    socket.on("disconnect", () => {
        if (socket.partner) {
            socket.partner.emit("partner-disconnected");
            socket.partner.partner = null;
        }
        if (waitingUser === socket) {
            waitingUser = null;
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log("Server running on port " + PORT);
});
